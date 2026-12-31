const test = require('node:test');
const assert = require('node:assert');
const D = require('../doan.js');

const route = [
  { lat: 10.8230, lng: 106.6297 }, { lat: 10.9428, lng: 107.1403 }, { lat: 11.1972, lng: 107.3519 },
  { lat: 11.5480, lng: 107.8077 }
];

test('chuẩn hoá số điện thoại', () => {
  for (const s of ['0909100001', '+84 909.100.001', '84909100001', '0084909100001']) assert.equal(D.phone(s), '0909100001');
  assert.deepEqual(D.phones('0909 100 001, +84909100002, 0909100001').value, ['0909100001', '0909100002']);
  assert.ok(D.phones('').error);
  assert.ok(D.phones('0909100001, 123').error);
});

test('đọc toạ độ copy từ Google Maps', () => {
  assert.deepEqual(D.coords('11.5480, 107.8077'), { lat: 11.548, lng: 107.8077 });
  assert.equal(D.coords('Bảo Lộc'), null);
  assert.equal(D.coords('107.8, 200'), null);
});

test('xếp xe vào đúng chỗ trên hành trình', () => {
  assert.deepEqual(D.place({ lat: 11.20, lng: 107.355 }, route), { at: 2, moving: false });
  assert.deepEqual(D.place({ lat: 11.40, lng: 107.60 }, route), { at: 2, moving: true });
  assert.deepEqual(D.place({ lat: 10.88, lng: 106.90 }, route), { at: 0, moving: true });
  assert.deepEqual(D.place({ lat: 11.62, lng: 107.95 }, route), { at: 2, moving: true });
  assert.equal(D.place(null, route), null);
  assert.equal(D.place({ lat: 1, lng: 1 }, []), null);
});

test('ghi rõ khi vị trí đã cũ', () => {
  assert.equal(D.age(0, 60000), '');
  assert.equal(D.age(0, 12 * 60000), 'Vị trí cách đây 12 phút');
  assert.equal(D.age(0, 3 * 3600000), 'Vị trí cách đây 3 giờ');
});

// Firestore giả: đủ để kiểm tra lệnh nào được ghi.
function fake({ deny = false } = {}) {
  const docs = {};
  const write = (p, d) => { docs[p] = d; };
  const col = (p) => ({ doc: (id = 'moi1') => doc(p + '/' + id) });
  const doc = (p) => ({
    path: p, id: p.split('/').pop(), collection: (c) => col(p + '/' + c),
    set: async (d) => { if (deny) throw Object.assign(new Error('x'), { code: 'permission-denied' }); write(p, d); },
    get: async () => ({ exists: p in docs, data: () => docs[p] })
  });
  const db = {
    collection: col,
    batch() {
      const ops = [];
      return { set: (r, d, o) => ops.push(() => write(r.path, o ? { ...docs[r.path], ...d } : d)), delete: (r) => ops.push(() => delete docs[r.path]), commit: async () => ops.forEach((f) => f()) };
    }
  };
  return { docs, store: D.firebaseStore({ db, auth: { currentUser: { uid: 'u1' } }, stamp: () => 5, serverTime: () => 'gio-may-chu', newKey: () => 'khoa-moi' }) };
}

test('đăng nhập: số lạ bị từ chối, số đã đăng ký trả về xe', async () => {
  assert.equal(await fake({ deny: true }).store.login('0911111111'), null);
  const { docs, store } = fake();
  docs['so/0909100001'] = { xe: 'x1' };
  assert.equal(await store.login('0909100001'), 'x1');
  assert.deepEqual(docs['vao/u1'], { so: '0909100001' });
});

test('sửa xe: gỡ số cũ, thêm số mới; xoá xe thì xoá cả số và vị trí', async () => {
  const { docs, store } = fake();
  docs['so/0909100001'] = { xe: 'x1' };
  docs['doan/chinh/vitri/x1'] = {};
  await store.saveCar({ id: 'x1', name: 'Xe 01', type: 'Triton', leader: 'A' }, ['0909100002'], ['0909100001']);
  assert.ok(!('so/0909100001' in docs));
  assert.equal(docs['doan/chinh/bimat/bodam'].ma, 'khoa-moi');   // gỡ số thì đổi khoá bộ đàm
  assert.deepEqual(docs['so/0909100002'], { xe: 'x1' });
  assert.deepEqual(docs['doan/chinh/xe/x1'], { name: 'Xe 01', type: 'Triton', leader: 'A' });
  await store.deleteCar('x1', ['0909100002']);
  assert.deepEqual(Object.keys(docs), ['doan/chinh/bimat/bodam']);
});

test('cấp ID kế tiếp', () => {
  assert.equal(D.nextCode([]), 'XT-01');
  assert.equal(D.nextCode([{ code: 'XT-01' }, { code: 'XT-11' }, { code: 'Y tế' }]), 'XT-12');
});

test('trạng thái xe', () => {
  const r = route.map((s, i) => ({ ...s, id: 's' + i }));
  const car = { stop: 's2', task: 'Phát quà' };
  const step = { viec: D.jobKey(car) };
  const here = { lat: 11.1972, lng: 107.3519, at: 0 };
  const key = (c, spot, st, now = 0) => D.status(c, spot, st, r, now).key;
  assert.equal(key(car, null, null), 'wait');
  assert.equal(key(car, null, step), 'got');
  assert.equal(key(car, here, step), 'there');
  assert.equal(key({ ...car, stop: 's3' }, here, null), 'rest');
  assert.equal(key(car, { lat: 11.4, lng: 107.6, at: 0 }, null), 'move');
  assert.equal(key(car, here, null, 3600000), 'wait');           // vị trí cũ không dùng
  assert.equal(key({ ...car, task: 'Việc mới' }, null, step), 'wait'); // đổi việc phải nhận lại
  assert.equal(key({ stop: '', task: '' }, null, null), 'none');
});

test('nhắn tin ghi đúng xe gửi và giờ máy chủ', async () => {
  const { docs, store } = fake();
  await store.send('x1', 'Chào cả đoàn');
  assert.deepEqual(docs['doan/chinh/tin/moi1'], { xe: 'x1', noi: 'Chào cả đoàn', at: 'gio-may-chu' });
});


test('tin thoại: tiếng lưu riêng, tin chỉ giữ mã tiếng', async () => {
  const { docs, store } = fake();
  await store.sendNote('x1', { text: 'abc,def', seconds: 3 });
  assert.deepEqual(docs['doan/chinh/tin/moi1'], { xe: 'x1', noi: '', am: 'moi1', giay: 3, at: 'gio-may-chu' });
  assert.equal(await store.note('moi1'), 'abc,def');
  assert.equal(await store.note('khong-co'), null);
});

test('trang giới thiệu chỉ có thông tin chuyến đi', async () => {
  const { docs, store } = fake();
  await store.saveTrip({ ten: 'Lâm Đồng', nhan: true });
  await store.saveTrip({ hanhTrinh: [{ id: 's1', name: 'Bảo Lộc', note: '100 phần quà', qua: true, lat: 1, lng: 2 }] });
  assert.deepEqual(docs['congkhai/chinh'], { ten: 'Lâm Đồng', nhan: true, diem: [{ name: 'Bảo Lộc', note: '100 phần quà', gio: '', qua: true }] });
  assert.deepEqual(D.publicPart({ ten: 'A', phones: {}, cars: [] }), { ten: 'A' });
});

test('đăng ký rồi được cấp ID thì ra khỏi danh sách chờ', async () => {
  const { docs, store } = fake();
  assert.equal(await store.signup('0909100021', 'Đạt', 'Innova'), true);
  assert.deepEqual(docs['dangky/0909100021'], { ten: 'Đạt', xe: 'Innova', uid: 'u1', at: 'gio-may-chu' });
  await store.saveCar({ code: 'XT-11', name: 'Xe Đạt' }, ['0909100021'], [], '0909100021');
  assert.ok(!('dangky/0909100021' in docs));
  assert.deepEqual(docs['so/0909100021'], { xe: 'moi1' });
  assert.equal(await fake({ deny: true }).store.signup('0909100021', 'B', 'C'), false);
});

test('số của admin được nhận ra, bản mẫu chỉ hỏi mã lần đầu', async () => {
  const { docs, store } = fake();
  docs['so/0909100000'] = { xe: 'admin' };
  assert.equal(await store.login('0909100000'), 'admin');
  const demo = D.demoStore();
  assert.equal(await demo.login('0909100000'), 'admin');
  assert.equal(await demo.leaderReady(), false);
  await demo.leaderLogin('x');
  assert.equal(await demo.leaderReady(), true);
});

test('địa chỉ điểm dừng: gọn, không lộ số hẻm, không ghi đè điểm đã đổi', () => {
  assert.equal(D.addressText({ road: 'Hẻm 62 Thân Văn Nhiếp', suburb: 'Phường Bình Trưng', city: 'Thành phố Hồ Chí Minh' }), 'Thân Văn Nhiếp, Phường Bình Trưng, TP.HCM');
  assert.equal(D.addressText({ road: 'Đường cao tốc Thành phố Hồ Chí Minh – Long Thành – Dầu Giây', county: 'Xã Xuân Quế', state: 'Thành phố Đồng Nai' }), 'Cao tốc TP.HCM – Long Thành – Dầu Giây, Xã Xuân Quế, Đồng Nai');
  assert.equal(D.addressText({ road: 'Quốc lộ 28B', county: 'Xã Ninh Gia', village: 'Ninh Hòa', state: 'Tỉnh Lâm Đồng' }), 'Quốc lộ 28B, Xã Ninh Gia, Lâm Đồng');
  assert.equal(D.addressText({}), '');
  const route = [{ id: 'a', lat: 1, lng: 2 }, { id: 'b', lat: 9, lng: 9 }, { id: 'c', lat: 3, lng: 3, dc: 'Tự gõ' }];
  const out = D.withAddresses(route, { a: { lat: 1, lng: 2, dc: 'A' }, b: { lat: 5, lng: 5, dc: 'B' }, c: { lat: 3, lng: 3, dc: 'C' } });
  assert.deepEqual(out.map((s) => s.dc), ['A', undefined, 'Tự gõ']);
  assert.equal(D.publicPart({ hanhTrinh: out }).diem[0].dc, 'A');
  assert.ok(!('lat' in D.publicPart({ hanhTrinh: out }).diem[0]));
});
