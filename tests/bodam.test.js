const test = require('node:test');
const assert = require('node:assert');
const B = require('../bodam.js');

test('nén rồi giải nén vẫn giống tiếng gốc, mất gói không hỏng gói sau', () => {
  const packets = [];
  const p = B.packer(48000, (t) => packets.push(t));
  const input = Float32Array.from({ length: 48000 }, (_, i) => .5 * Math.sin(i * 2 * Math.PI * 440 / 48000));
  p.push(input); p.flush();
  assert.equal(packets.length, 4);                       // 1 giây = 4 gói
  assert.ok(packets.join('').length < 6000);             // dưới 6 KB mỗi giây
  const out = B.decode(B.fromText(packets[2]));          // chỉ giải mã gói thứ ba
  assert.equal(out.length, 2000);
  let err = 0;
  out.forEach((v, i) => { err += (v - .5 * Math.sin((4000 + i + .5) * 2 * Math.PI * 440 / 8000)) ** 2; });
  assert.ok(Math.sqrt(err / 2000) < .03, 'sai số ' + Math.sqrt(err / 2000));
});

test('44100 mẫu mỗi giây cũng ra đúng độ dài; gói hỏng thì bỏ qua', () => {
  let n = 0;
  const p = B.packer(44100, (t) => { n += B.decode(B.fromText(t)).length; });
  p.push(new Float32Array(44100)); p.flush();
  assert.ok(Math.abs(n - 8000) <= 1);
  assert.equal(B.decode(new Uint8Array(2)).length, 0);
});

// Realtime Database giả.
function fakeDb() {
  const tree = {}, subs = [];
  const get = (p) => p.split('/').reduce((o, k) => (o == null ? undefined : o[k]), tree);
  const put = (p, v) => {
    const ks = p.split('/'); const last = ks.pop();
    const o = ks.reduce((a, k) => (a[k] = a[k] || {}), tree);
    if (v == null) delete o[last]; else o[last] = v;
    subs.forEach((s) => {
      if (s.ev === 'value' && s.p === p) s.f({ val: () => get(p) ?? null });
      if (s.ev === 'child_added' && s.p === ks.join('/') && v != null) s.f({ val: () => v });
    });
  };
  const ref = (p) => ({
    child: (k) => ref(p + '/' + k),
    set: async (v) => put(p, v), remove: async () => put(p, null),
    onDisconnect: () => ({ remove() {}, cancel() {} }),
    transaction: async (f) => {
      const next = f(get(p) ?? null);
      if (next !== undefined) put(p, next);
      return { committed: next !== undefined, snapshot: { val: () => get(p) ?? null } };
    },
    on(ev, f) {
      subs.push({ p, ev, f });
      if (ev === 'value') f({ val: () => get(p) ?? null });
      else Object.values(get(p) || {}).forEach((v) => f({ val: () => v }));
    },
    off(ev, f) { for (let i = subs.length - 1; i >= 0; i--) if (subs[i].p === p && (!f || subs[i].f === f)) subs.splice(i, 1); }
  });
  return { tree, ref };
}

test('phát ngay từng gói, mỗi lúc một xe nói, nói xong không còn gì lưu lại', async () => {
  const rtdb = fakeDb();
  let time = 1000;
  const link = B.firebaseLink({ rtdb, serverTime: () => time, now: () => time, clear: 5 });
  const log = [];
  const off = link.listen('k', { start: (xe) => log.push('bat ' + xe), packet: (t) => log.push(t), end: () => log.push('het') });
  const a = await link.claim('k', 'x1');
  await a.send('g1');
  assert.deepEqual(log, ['bat x1', 'g1']);               // nghe được khi người kia còn đang nói
  assert.deepEqual(await link.claim('k', 'x2'), { busy: 'x1' });
  await a.send('g2');
  await a.end();
  assert.deepEqual(log, ['bat x1', 'g1', 'g2', 'het']);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(rtdb.tree.kenh.k, { goi: {} });
  const b = await link.claim('k', 'x2');                 // x2 rớt mạng giữa chừng
  assert.ok(b.lan);
  time += 40000;
  assert.ok((await link.claim('k', 'x3')).lan);          // quá hạn thì xe khác lấy được kênh
  off();
});
