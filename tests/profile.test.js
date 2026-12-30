const test = require('node:test');
const assert = require('node:assert');
const { parse, apply, save, load } = require('../profile.js');

const input = { name: 'Xe 01', plate: '51a-1', leader: 'An', phone: '0912 345 678', members: 'An, Bình', maxPax: '4' };
const memory = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };

test('chuẩn hoá và chặn dữ liệu sai', () => {
  assert.deepEqual(parse(input).value.members, ['An', 'Bình']);
  assert.equal(parse(input).value.phone, '0912345678');
  assert.ok(parse({ ...input, leader: ' ' }).error);
  assert.ok(parse({ ...input, phone: '123' }).error);
  assert.ok(parse({ ...input, maxPax: '1' }).error);
  assert.ok(!/[<>]/.test(parse({ ...input, name: '<b>x</b>' }).value.name));
});

test('lưu rồi nạp lại, điểm danh không vượt số chỗ', () => {
  const storage = memory();
  save(storage, 'v01', parse({ ...input, maxPax: 2 }).value);
  const vehicles = [{ id: 'v01', checkedInPax: 4 }, { id: 'v02', checkedInPax: 4, name: 'giữ nguyên' }];
  load(storage, vehicles);
  assert.equal(vehicles[0].leader, 'An');
  assert.equal(vehicles[0].checkedInPax, 2);
  assert.equal(vehicles[1].name, 'giữ nguyên');
});
