const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../bando.js');

test('đổi toạ độ sang điểm ảnh đúng phép chiếu bản đồ', () => {
  assert.deepEqual(B.toPx({ lat: 0, lng: 0 }, 0), { x: 128, y: 128 });
  const a = B.toPx({ lat: 10.8, lng: 106.7 }, 8), b = B.toPx({ lat: 12, lng: 108.1 }, 8);
  assert.ok(b.x > a.x && b.y < a.y);
});
test('khoá Google Maps: nhận khoá đủ dài, không nhận link hay chữ có dấu cách', () => {
  assert.ok(B.validKey('x'.repeat(39)));
  assert.ok(!B.validKey('abc') && !B.validKey('https://developers.google.com/maps/demo-key') && !B.validKey('khoa cua toi o day nhe ban oi'));
});
