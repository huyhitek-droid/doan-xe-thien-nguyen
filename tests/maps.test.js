const test = require('node:test');
const assert = require('node:assert');
const { mapsLink } = require('../doan.js');
const { expand } = require('../api/maps.js');

// Link thật lấy từ Google Maps ngày 31/12/2026.
const DIR = 'https://www.google.com/maps/dir/D%E1%BA%A7u+Gi%C3%A2y,+%C4%90%E1%BB%93ng+Nai,+Vi%E1%BB%87t+Nam/%C4%90%E1%BB%8Bnh+Qu%C3%A1n,+%C4%90%E1%BB%93ng+Nai,+Vi%E1%BB%87t+Nam/1+B%E1%BA%A3o+L%E1%BB%99c,+L%C3%A2m+%C4%90%E1%BB%93ng,+Vi%E1%BB%87t+Nam/11.5815,108.0764/@11.2540886,106.9470534,9z/data=!3m1!4b1!4m20!4m19!1m5!1m1!1s0x3174fc96c6af61d9:0x2175575cd6e6cc70!2m2!1d107.1366365!2d10.9279337!1m5!1m1!1s0x31745ef4161199dd:0xd4c2704b2561120d!2m2!1d107.36123!2d11.1218314!1m5!1m1!1s0x3173f7429052cd65:0x4f85103ca709be32!2m2!1d107.8465394!2d11.5614283!1m0?entry=ttu';

test('đọc đường đi nhiều điểm', () => {
  assert.deepEqual(mapsLink(DIR), [
    { name: 'Dầu Giây', lat: 10.9279337, lng: 107.1366365 }, { name: 'Định Quán', lat: 11.1218314, lng: 107.36123 },
    { name: '1 Bảo Lộc', lat: 11.5614283, lng: 107.8465394 }, { name: '', lat: 11.5815, lng: 108.0764 }
  ]);
});

test('điểm kéo chỉnh đường không bị tính là điểm dừng', () => {
  const via = DIR.replace('!1m5!1m1!1s0x31745ef', '!3m4!1m2!1d107.2!2d11.0!3s0x1:0x2!1m5!1m1!1s0x31745ef');
  assert.equal(mapsLink(via)[1].lat, 11.1218314);
  assert.equal(mapsLink(via).length, 4);
});

test('các dạng link khác', () => {
  assert.deepEqual(mapsLink('https://www.google.com/maps/place/Ch%E1%BB%A3+B%E1%BA%A3o+L%E1%BB%99c/@11.5,107.8,17z/data=!3m1!4b1!4m6!3m5!1s0x1:0x2!8m2!3d11.5480!4d107.8077!16s'),
    [{ name: 'Chợ Bảo Lộc', lat: 11.548, lng: 107.8077 }]);
  assert.deepEqual(mapsLink('https://maps.google.com/?saddr=10.8,106.6&daddr=B%E1%BA%A3o+L%E1%BB%99c+to:11.58,108.07'),
    [{ name: '', lat: 10.8, lng: 106.6 }, { name: 'Bảo Lộc', lat: null, lng: null }, { name: '', lat: 11.58, lng: 108.07 }]);
  assert.deepEqual(mapsLink('https://www.google.com/maps/dir/?api=1&origin=10.8,106.6&destination=11.5,107.8&waypoints=11,107.1|11.1,107.3').map((p) => p.lat), [10.8, 11, 11.1, 11.5]);
  assert.deepEqual(mapsLink('không phải link'), []);
});

test('mở link rút gọn, chỉ đi theo địa chỉ của Google', async () => {
  const hop = (to) => async () => ({ headers: new Map([['location', to]]) });
  assert.equal(await expand('https://maps.app.goo.gl/abc', hop(DIR)), DIR);
  assert.equal(await expand('https://maps.app.goo.gl/abc', hop('https://consent.google.com/m?continue=' + encodeURIComponent(DIR))), DIR);
  assert.equal(await expand('https://maps.app.goo.gl/abc', hop('http://169.254.169.254/')), null);
  assert.equal(await expand('https://evil.example/', hop(DIR)), null);
});

test('link chia sẻ từ điện thoại ghi toạ độ kiểu khác', () => {
  // Cấu trúc như link thật ngày 31/12/2026, toạ độ hai đầu đã thay bằng số khác.
  const phone = 'https://www.google.com/maps/dir/10.8,106.7/Lighthouse+coffee+and+homestay+-+H%E1%BA%A3i+%C4%90%C4%83ng/12.1,108.2/data=!4m14!4m13!1m1!4e1!1m5!1m4!1s0x31714f2f1f28a6a7:0x5f91fd4747b308a3!8m2!3d11.6202893!4d108.3038011!1m1!4e1!2m1!11b1!3e0?utm_source=mstt_0';
  assert.deepEqual(mapsLink(phone), [
    { name: '', lat: 10.8, lng: 106.7 }, { name: 'Lighthouse coffee and homestay - Hải Đăng', lat: 11.6202893, lng: 108.3038011 }, { name: '', lat: 12.1, lng: 108.2 }
  ]);
});

test('đường đi thật: gọn, đúng hai đầu, đổi lịch trình thì phải hỏi lại', async () => {
  const D = require('../doan.js');
  const route = [{ lat: 10.8, lng: 106.7 }, { lat: 11.62, lng: 108.3 }];
  const coordinates = Array.from({ length: 2000 }, (_, i) => [106.7 + 1.6 * i / 1999, 10.8 + .82 * i / 1999 + .05 * Math.sin(i / 90)]);
  let asked = '';
  const road = await D.findRoad(route, async (u) => { asked = u; return { json: async () => ({ code: 'Ok', routes: [{ geometry: { coordinates } }] }) }; });
  assert.ok(asked.includes('/driving/106.7,10.8;108.3,11.62?'));
  const line = D.unpackLine(road.line);
  assert.ok(line.length > 20 && line.length < 400, 'số điểm ' + line.length);
  assert.deepEqual(line[0], [10.8, 106.7]);
  assert.equal(road.k, D.roadKey(route));
  assert.notEqual(road.k, D.roadKey(route.concat({ lat: 12, lng: 108 })));
  await assert.rejects(D.findRoad(route, async () => ({ json: async () => ({ code: 'NoRoute' }) })));
  assert.deepEqual(D.unpackLine(''), []);
  assert.equal(D.embedUrl(route.concat({ lat: 12, lng: 108 })), 'https://www.google.com/maps?saddr=10.8,106.7&daddr=11.62,108.3+to:12,108&hl=vi&output=embed');
});
