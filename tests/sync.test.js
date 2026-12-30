const test = require('node:test');
const assert = require('node:assert');
const { createSync } = require('../sync.js');

function fakeDb(delay = 0) {
  const data = new Map();
  const listeners = [];
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const notify = () => listeners.forEach((fn) => fn());
  const write = (path, value, merge) => data.set(path, { ...(merge ? data.get(path) : {}), ...copy(value) });
  const snapDoc = (path) => ({ id: path.split('/').pop(), exists: data.has(path), data: () => data.has(path) ? copy(data.get(path)) : undefined });
  const docRef = (path) => ({
    path,
    collection: (name) => colRef(`${path}/${name}`),
    set: async (v, o) => { write(path, v, o && o.merge); notify(); },
    onSnapshot: (fn) => { const run = () => fn(snapDoc(path)); const attach = () => { listeners.push(run); run(); }; if (delay) setTimeout(attach, delay); else attach(); }
  });
  const colRef = (path) => ({
    doc: (id) => docRef(`${path}/${id}`),
    onSnapshot: (fn) => {
      const run = () => {
        const docs = [...data.keys()].filter((k) => k.startsWith(path + '/') && k.split('/').length === path.split('/').length + 1).map(snapDoc);
        fn({ docs, empty: !docs.length });
      };
      const attach = () => { listeners.push(run); run(); };
      if (delay) setTimeout(attach, delay); else attach();
    }
  });
  return {
    collection: colRef,
    runTransaction: async (body) => {
      const ops = [];
      const result = await body({
        get: async (ref) => snapDoc(ref.path),
        set: (ref, v) => ops.push([ref.path, v, false]),
        update: (ref, v) => ops.push([ref.path, v, true])
      });
      ops.forEach((op) => write(...op));
      notify();
      return result;
    }
  };
}

const sample = () => ({
  broadcastText: 'xin chào',
  sosAlert: null,
  vehicles: ['v01', 'v02'].map((id) => ({ id, code: id, giftBoxes: 10, checkedInPax: 4, status: 'moving', lat: 1, lng: 2 })),
  tasks: [{ id: 't1', vehicleId: 'v01', title: 'A', done: false }],
  taskSwaps: [{ id: 'sw1', type: 'gift', fromVehicleId: 'v01', toVehicleId: 'v02', taskId: null, giftCount: 5, status: 'pending' }],
  swapLog: []
});

async function twoPhones() {
  const db = fakeDb();
  const make = async () => {
    const state = sample();
    const sync = createSync({ db, tripId: 'x'.repeat(24), state, onChange() {}, onError: assert.fail });
    await sync.start();
    return { state, sync };
  };
  return [await make(), await make()];
}

test('thay đổi trên máy này hiện ở máy kia, không ghi đè nhau', async () => {
  const [a, b] = await twoPhones();
  a.state.vehicles[0].checkedInPax = 3;
  a.sync.flush();
  b.state.vehicles[1].status = 'arrived';
  b.state.broadcastText = 'đi tiếp';
  b.sync.flush();
  for (const { state } of [a, b]) {
    assert.equal(state.vehicles[0].checkedInPax, 3);
    assert.equal(state.vehicles[1].status, 'arrived');
    assert.equal(state.broadcastText, 'đi tiếp');
  }
});

test('xác nhận hai lần chỉ chuyển quà một lần', async () => {
  const [a, b] = await twoPhones();
  assert.equal(await a.sync.resolveSwap('sw1', true, '07:00'), 'accepted');
  assert.equal(await b.sync.resolveSwap('sw1', true, '07:00'), 'stale');
  assert.deepEqual(b.state.vehicles.map((v) => v.giftBoxes), [5, 15]);
  assert.equal(b.state.swapLog.length, 1);
});

test('không đủ quà thì không chuyển', async () => {
  const [a, b] = await twoPhones();
  a.state.vehicles[0].giftBoxes = 2;
  a.sync.flush();
  assert.equal(await b.sync.resolveSwap('sw1', true, '07:00'), 'not-enough');
  assert.equal(b.state.vehicles[1].giftBoxes, 10);
});

test('chữ từ máy khác không chèn được HTML', async () => {
  const [a, b] = await twoPhones();
  a.state.tasks[0].title = '<img src=x onerror="alert(1)">';
  a.sync.flush();
  assert.ok(!/[<>"]/.test(b.state.tasks[0].title));
});

test('start() chỉ xong khi dữ liệu đã tải, sửa ngay sau đó không bị mất', async () => {
  const db = fakeDb(20);
  const state = sample();
  const sync = createSync({ db, tripId: 'y'.repeat(24), state, onChange() {}, onError: assert.fail });
  await sync.start();
  state.broadcastText = 'mới';
  sync.flush();
  const other = sample();
  await createSync({ db, tripId: 'y'.repeat(24), state: other, onChange() {}, onError: assert.fail }).start();
  assert.equal(other.broadcastText, 'mới');
});
