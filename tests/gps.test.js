const test = require('node:test');
const assert = require('node:assert');
const { gapStats, shouldSend } = require('../gps.js');

const km = (a, b, c, d) => Math.hypot(a - c, b - d) * 111;
const now = 1_000_000_000;
const car = (lat, gpsAt) => ({ lat, lng: 0, gpsAt });

test('chưa có GPS thật thì dùng vị trí mẫu', () => {
  assert.equal(gapStats([car(0), car(0.1)], km, now).mode, 'demo');
});

test('chỉ so các xe đang phát, bỏ xe vị trí mẫu và xe mất tín hiệu', () => {
  const s = gapStats([car(0, now), car(0.01, now), car(5), car(9, now - 10 * 60000)], km, now);
  assert.equal(s.mode, 'live');
  assert.equal(s.liveCount, 2);
  assert.ok(Math.abs(s.maxGap - 1.11) < 0.01);
});

test('xe dẫn đầu chưa phát GPS thì không kết luận', () => {
  assert.equal(gapStats([car(0), car(1, now), car(2, now)], km, now).mode, 'waiting');
});

test('đứng yên thì chỉ gửi lại sau 2 phút', () => {
  assert.equal(shouldSend(car(0, now), car(0, now + 30000), km), false);
  assert.equal(shouldSend(car(0, now), car(0, now + 120000), km), true);
  assert.equal(shouldSend(car(0, now), car(0.002, now + 30000), km), true);
});
