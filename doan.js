// Dữ liệu của bản gọn: tính vị trí xe trên hành trình và đọc/ghi Firebase. Tách khỏi giao diện để kiểm thử được.
(function (root) {
  const AT_STOP_KM = 2;              // trong vòng 2 km quanh điểm dừng thì coi là đang ở đó
  const OLD_MS = 5 * 60 * 1000;      // quá 5 phút thì ghi rõ vị trí đã cũ

  // "+84 909.100.001", "84909100001" và "0909 100 001" là cùng một số.
  const phone = (s) => String(s || '').replace(/\D/g, '').replace(/^(00)?84(?=\d{9}$)/, '0');
  const validPhone = (s) => /^0\d{9}$/.test(s);

  function phones(text) {
    const list = String(text || '').split(/[,;\n]/).filter((x) => x.trim()).map(phone);
    if (!list.length) return { error: 'Hãy nhập ít nhất một số điện thoại.' };
    const bad = list.find((x) => !validPhone(x));
    if (bad !== undefined) return { error: `Số "${bad}" không đủ 10 số. Nhiều số thì cách nhau bằng dấu phẩy.` };
    return { value: [...new Set(list)] };
  }

  // Nhận "11.5480, 107.8077" như khi copy từ Google Maps.
  function coords(text) {
    const m = String(text || '').trim().match(/^\(?\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*\)?$/);
    if (!m) return null;
    const lat = Number(m[1]), lng = Number(m[2]);
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
  }

  // Đọc link Google Maps: đường đi (nhiều điểm) hoặc một địa điểm.
  // Trả về [{ name, lat, lng }]; điểm nào link không ghi toạ độ thì lat là null.
  function mapsLink(link) {
    let url;
    try { url = new URL(link); } catch (e) { return []; }
    const text = (s) => { try { s = decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) {} return s.trim(); };
    const make = (raw, pos) => {
      const own = coords(raw);
      return { name: own ? '' : raw.split(',')[0].trim().slice(0, 60), lat: null, lng: null, ...(own || pos) };
    };
    const parts = url.pathname.split('/');
    const data = text(parts.find((x) => x.startsWith('data=')) || '');
    const kind = parts.indexOf('maps') + 1;
    if (parts[kind] === 'place') {
      const m = /!3d(-?[\d.]+)!4d(-?[\d.]+)/.exec(data) || /\/@(-?[\d.]+),(-?[\d.]+)/.exec(url.pathname);
      return [make(text(parts[kind + 1] || ''), m && { lat: +m[1], lng: +m[2] })];
    }
    let names = [];
    if (parts[kind] === 'dir') {
      for (const x of parts.slice(kind + 1)) { if (/^(@|data=|am=)/.test(x)) break; names.push(text(x)); }
    }
    const q = url.searchParams;
    if (!names.filter(Boolean).length) {
      names = q.get('destination') ? [q.get('origin') || '', ...(q.get('waypoints') || '').split('|'), q.get('destination')]
        : q.get('daddr') ? [q.get('saddr') || '', ...q.get('daddr').split(/\s+to:/)]
          : [q.get('q') || q.get('query') || ''];
      names = names.map((x) => x.trim());
    }
    names = names.filter(Boolean);
    // Mỗi điểm trong data là !2m2!1dKINH!2dVĨ (máy tính) hoặc !8m2!3dVĨ!4dKINH (điện thoại); điểm gõ bằng toạ độ là !1m0. Điểm kéo chỉnh đường (!1m2!1d) không tính.
    const found = [...data.matchAll(/!2m2!1d(-?[\d.]+)!2d(-?[\d.]+)|!8m2!3d(-?[\d.]+)!4d(-?[\d.]+)/g)]
      .map((m) => (m[1] ? { lat: +m[2], lng: +m[1] } : { lat: +m[3], lng: +m[4] }));
    const need = names.filter((n) => !coords(n)).length;
    const every = found.length === names.length;
    const some = found.length === need;
    return names.map((n) => make(n, every || (some && !coords(n)) ? found.shift() : null));
  }

  // ---- Đường đi thật trên bản đồ ----
  const spot = (s) => s.lat + ',' + s.lng;
  const roadKey = (route) => route.map((s) => s.lat.toFixed(4) + ',' + s.lng.toFixed(4)).join(';');
  const embedUrl = (route) => 'https://www.google.com/maps?saddr=' + spot(route[0]) + '&daddr=' + route.slice(1).map(spot).join('+to:') + '&hl=vi&output=embed';
  const openUrl = (route) => 'https://www.google.com/maps/dir/' + route.map(spot).join('/');

  // Bỏ bớt điểm lệch chưa tới khoảng 40 m, để đường 300 km chỉ còn vài KB.
  function simplify(pts, tol = 0.0004) {
    const keep = new Uint8Array(pts.length);
    keep[0] = keep[pts.length - 1] = 1;
    const jobs = [[0, pts.length - 1]];
    while (jobs.length) {
      const [a, b] = jobs.pop();
      const dx = pts[b][1] - pts[a][1], dy = pts[b][0] - pts[a][0], len = Math.hypot(dx, dy);
      let far = 0, at = 0;
      for (let i = a + 1; i < b; i++) {
        const ex = pts[i][1] - pts[a][1], ey = pts[i][0] - pts[a][0];
        const d = len ? Math.abs(dx * ey - dy * ex) / len : Math.hypot(ex, ey);
        if (d > far) { far = d; at = i; }
      }
      if (far > tol) { keep[at] = 1; jobs.push([a, at], [at, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  const packLine = (pts) => simplify(pts).map((p) => p[0].toFixed(4) + ',' + p[1].toFixed(4)).join(' ');
  const unpackLine = (text) => String(text || '').split(' ').map((p) => p.split(',').map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite));

  // Hỏi máy chủ chỉ đường miễn phí OSRM. Chỉ máy admin hỏi, mỗi lần đổi lịch trình một lần, rồi lưu cho cả đoàn.
  async function findRoad(route, get = fetch) {
    const res = await get('https://router.project-osrm.org/route/v1/driving/' + route.map((s) => s.lng + ',' + s.lat).join(';') + '?overview=full&geometries=geojson');
    const data = await res.json();
    if (data.code !== 'Ok') throw new Error(data.code || 'no-road');
    return { k: roadKey(route), line: packLine(data.routes[0].geometry.coordinates.map((c) => [c[1], c[0]])) };
  }

  // ---- Địa chỉ của điểm dừng ----
  // Chỉ lấy đường, xã, tỉnh; không lấy số hẻm vì trang giới thiệu ai cũng xem được.
  function addressText(a) {
    const road = String(a.road || '').replace(/^(Hẻm|Ngõ|Ngách|Kiệt) \S+ /, '').replace('Đường cao tốc', 'Cao tốc').replace('Thành phố Hồ Chí Minh', 'TP.HCM');
    const area = a.county || a.suburb || a.town || a.city_district || a.village || '';
    const province = String(a.state || a.city || '').replace('Thành phố Hồ Chí Minh', 'TP.HCM').replace(/^(Tỉnh|Thành phố) /, '');
    return [road, area, province].filter((x, i, all) => x && all.indexOf(x) === i).join(', ').slice(0, 160);
  }
  async function findAddress(s, get = fetch) {
    const res = await get(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=vi&lat=${s.lat}&lon=${s.lng}`);
    if (!res.ok) throw new Error('address-' + res.status);
    return addressText((await res.json()).address || {});
  }
  // Ghép địa chỉ vừa tìm vào lịch trình mới nhất; điểm đã đổi chỗ hoặc đã có địa chỉ thì giữ nguyên.
  const withAddresses = (route, found) => route.map((s) => {
    const f = found[s.id];
    return f && s.dc === undefined && f.lat === s.lat && f.lng === s.lng ? { ...s, dc: f.dc } : s;
  });

  function km(aLat, aLng, bLat, bLng) {
    const r = Math.PI / 180;
    const h = Math.sin((bLat - aLat) * r / 2) ** 2 +
      Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin((bLng - aLng) * r / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }

  // Trả về { at, moving }: đang ở điểm at, hoặc đang ở giữa điểm at và at + 1. null nếu chưa có vị trí.
  function place(pos, route) {
    if (!pos || !route.length) return null;
    let near = 0;
    let best = Infinity;
    route.forEach((s, i) => {
      const d = km(pos.lat, pos.lng, s.lat, s.lng);
      if (d < best) { best = d; near = i; }
    });
    if (best <= AT_STOP_KM || route.length === 1) return { at: near, moving: false };
    const kx = Math.cos(pos.lat * Math.PI / 180);
    let leg = 0;
    best = Infinity;
    for (let i = 0; i < route.length - 1; i++) {
      const ax = (route[i].lng - pos.lng) * kx, ay = route[i].lat - pos.lat;
      const dx = (route[i + 1].lng - route[i].lng) * kx, dy = route[i + 1].lat - route[i].lat;
      const len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < best) { best = d; leg = i; }
    }
    return { at: leg, moving: true };
  }

  function age(at, now) {
    const ms = now - at;
    if (ms < OLD_MS) return '';
    const min = Math.round(ms / 60000);
    if (min < 60) return `Vị trí cách đây ${min} phút`;
    if (min < 1440) return `Vị trí cách đây ${Math.floor(min / 60)} giờ`;
    return 'Vị trí cũ hơn 1 ngày';
  }

  const byCode = (a, b) => (a.code || '').localeCompare(b.code || '', 'vi', { numeric: true });

  // ID tiếp theo: XT-01, XT-02... lấy số lớn nhất đang có cộng 1.
  function nextCode(cars) {
    const max = Math.max(0, ...cars.map((c) => Number((/^XT-(\d+)$/i.exec(c.code) || [])[1]) || 0));
    return 'XT-' + String(max + 1).padStart(2, '0');
  }

  // Admin đổi nhiệm vụ thì chuỗi này đổi theo, nên xác nhận cũ không còn tính.
  const jobKey = (car) => (car.stop || '') + '|' + (car.task || '');

  // Phần ai có link cũng xem được. Chỉ gồm thông tin chuyến đi, không có xe, tên hay số điện thoại.
  function publicPart(fields) {
    const out = {};
    for (const k of ['tenDoan', 'ten', 'km', 'ngay', 'ngayVe', 'gioiThieu', 'doanLo', 'chuanBi', 'cachDi', 'nhan']) if (fields[k] !== undefined) out[k] = fields[k];
    if (fields.hanhTrinh) out.diem = fields.hanhTrinh.map((s) => ({ name: s.name, note: s.note || '', gio: s.gio || '', qua: !!s.qua, ...(s.dc ? { dc: s.dc } : {}) }));
    return out;
  }

  // Đi từ thiện là cùng góp sức nên app chỉ ghi xe đã sẵn sàng, không chấm ai xong ai chưa.
  const accepted = (car, step) => !!car.task && !!step && step.viec === jobKey(car);

  function status(car, spot, step, route, now) {
    const w = spot && !age(spot.at, now) ? place(spot, route) : null;
    if (w && w.moving) return { key: 'move', label: 'Đang di chuyển' };
    if (w) return route[w.at].id === car.stop ? { key: 'there', label: 'Đã đến điểm' } : { key: 'rest', label: 'Đang dừng' };
    if (!car.task) return { key: 'none', label: 'Chưa có nhiệm vụ' };
    return accepted(car, step) ? { key: 'got', label: 'Sẵn sàng' } : { key: 'wait', label: 'Đang chuẩn bị' };
  }

  // ---- Firebase ----
  // doan/chinh {tenDoan, ten, km, hanhTrinh}, .../xe/{id}, .../vitri/{id}, .../tiendo/{id}, .../tin/{id} {xe, noi, at, am?, giay?}, .../tieng/{id} {xe, at, goi}, .../bimat/bodam {ma: khoá kênh bộ đàm}; so/{sđt} {xe} (xe = 'admin' là số của admin); congkhai/chinh; dangky/{sđt} {ten, xe, uid, at}; vao/{uid} {so}; truongdoan/{uid} {ma}
  function firebaseStore({ db, auth, stamp, serverTime, newKey }) {
    const trip = db.collection('doan').doc('chinh');
    const cars = trip.collection('xe');
    const spots = trip.collection('vitri');
    const steps = trip.collection('tiendo');
    const chat = trip.collection('tin');
    const sounds = trip.collection('tieng');
    const radio = trip.collection('bimat').doc('bodam');
    const numbers = db.collection('so');
    const open = db.collection('congkhai').doc('chinh');
    const signups = db.collection('dangky');
    let stops = [];

    async function uid() {
      if (!auth.currentUser) await auth.signInAnonymously();
      return auth.currentUser.uid;
    }
    // Mất mạng thì lệnh ghi của Firestore chờ mãi, nên phải có hạn để báo cho người dùng.
    const limit = (p) => {
      let t;
      return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('timeout'), { code: 'timeout' })), 15000); })])
        .finally(() => clearTimeout(t));
    };
    const denied = (e) => e.code === 'permission-denied';

    async function claim(ref, data) {
      try {
        await limit(ref.set(data));
        return true;
      } catch (e) {
        if (denied(e)) return false;
        throw e;
      }
    }

    return {
      watchPublic: (onData, onError) => open.onSnapshot((s) => onData(s.exists ? s.data() : null), onError),
      // Trả về false nếu số này đã có người khác gửi đăng ký.
      async signup(number, ten, xe) {
        const id = await limit(uid());
        return claim(signups.doc(number), { ten, xe, uid: id, at: serverTime() });
      },
      dropSignup: (number) => limit(signups.doc(number).delete()),
      async login(number) {
        const id = await limit(uid());
        if (!await claim(db.collection('vao').doc(id), { so: number })) return null;
        const snap = await limit(numbers.doc(number).get());
        return snap.exists ? snap.data().xe : null;
      },
      // Máy này đã từng nhập đúng mã admin thì lần sau chỉ cần số điện thoại.
      async leaderReady() {
        try { await limit(signups.limit(1).get({ source: 'server' })); return true; }
        catch (e) { if (denied(e)) return false; throw e; }
      },
      async leaderLogin(code) {
        const id = await limit(uid());
        return claim(db.collection('truongdoan').doc(id), { ma: code });
      },
      // onError nhận lỗi từ chối quyền khi số đã bị admin xoá.
      watch(onData, onError, withPhones) {
        const data = { trip: {}, route: [], cars: [], spots: {}, steps: {}, phones: {}, msgs: [], signups: [], radioKey: undefined };
        const waiting = new Set(['trip', 'cars', 'spots', 'steps']);
        if (withPhones) waiting.add('phones');
        const got = (key, value) => {
          data[key] = value;
          waiting.delete(key);
          if (!waiting.size) onData(data);
        };
        const start = () => {
          const rows = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          stops = [
            trip.onSnapshot((s) => { const t = (s.exists && s.data()) || {}; data.route = t.hanhTrinh || []; got('trip', t); }, onError),
            cars.onSnapshot((s) => got('cars', rows(s).sort(byCode)), onError),
            spots.onSnapshot((s) => got('spots', Object.fromEntries(rows(s).map((x) => [x.id, x]))), onError),
            // 50 tin mới nhất. Tin chưa có giờ máy chủ thì dùng tạm giờ của máy.
            chat.orderBy('at', 'desc').limit(50).onSnapshot((s) => got('msgs', s.docs.map((d) => {
              const m = d.data({ serverTimestamps: 'estimate' });
              return { id: d.id, xe: m.xe, noi: m.noi, am: m.am, giay: m.giay, at: m.at ? m.at.toMillis() : Date.now(), pending: d.metadata.hasPendingWrites };
            }).reverse()), onError),
            radio.onSnapshot((s) => got('radioKey', s.exists ? s.data().ma : null), onError),
            steps.onSnapshot((s) => got('steps', Object.fromEntries(rows(s).map((x) => [x.id, x]))), onError)
          ];
          if (withPhones) {
            stops.push(numbers.onSnapshot((s) => {
              const out = {};
              rows(s).forEach((x) => (out[x.xe] = out[x.xe] || []).push(x.id));
              got('phones', out);
            }, onError));
            stops.push(signups.onSnapshot((s) => got('signups', rows(s).map((x) => ({ so: x.id, ten: x.ten, xe: x.xe }))), onError));
          }
        };
        let off = false;
        uid().then(() => { if (!off) start(); }).catch(onError);
        return () => { off = true; stops.forEach((f) => f()); stops = []; };
      },
      sendSpot: (carId, p) => spots.doc(carId).set({ lat: p.lat, lng: p.lng, at: stamp() }),
      // Mất mạng thì Firestore tự giữ tin và gửi khi có mạng lại.
      send: (from, text) => chat.doc().set({ xe: from, noi: text, at: serverTime() }),
      // Tin thoại: tiếng nằm riêng, ai bấm nghe mới tải, để mở app không phải tải hết tin cũ.
      sendNote(from, note) {
        const sound = sounds.doc();
        const batch = db.batch();
        batch.set(sound, { xe: from, at: serverTime(), goi: note.text });
        batch.set(chat.doc(), { xe: from, noi: '', am: sound.id, giay: note.seconds, at: serverTime() });
        return batch.commit();
      },
      async note(id) {
        const s = await limit(sounds.doc(id).get());
        return s.exists ? s.data().goi : null;
      },
      newRadioKey: () => radio.set({ ma: newKey() }),
      accept: (car) => limit(steps.doc(car.id).set({ viec: jobKey(car) })),
      saveCar(car, list, before, signup) {
        const ref = car.id ? cars.doc(car.id) : cars.doc();
        const batch = db.batch();
        const { id, ...fields } = car;
        if (signup) batch.delete(signups.doc(signup));   // đã cấp ID thì bỏ khỏi danh sách chờ
        batch.set(ref, fields);
        const gone = before.filter((x) => !list.includes(x));
        gone.forEach((x) => batch.delete(numbers.doc(x)));
        if (gone.length) batch.set(radio, { ma: newKey() });   // người bị gỡ số không nghe được bộ đàm nữa
        list.forEach((x) => batch.set(numbers.doc(x), { xe: ref.id }));
        return limit(batch.commit());
      },
      deleteCar(id, list) {
        const batch = db.batch();
        batch.delete(cars.doc(id));
        batch.delete(spots.doc(id));
        batch.delete(steps.doc(id));
        batch.set(radio, { ma: newKey() });
        list.forEach((x) => batch.delete(numbers.doc(x)));
        return limit(batch.commit());
      },
      saveTrip(fields) {
        const batch = db.batch();
        batch.set(trip, fields, { merge: true });
        const shown = publicPart(fields);
        if (Object.keys(shown).length) batch.set(open, shown, { merge: true });
        return limit(batch.commit());
      }
    };
  }

  // ---- Dữ liệu mẫu, chỉ nằm trong bộ nhớ ----
  function demoStore() {
    const L = 'Đi đầu / Tiền trạm', H = 'Hậu cần / Chở nhu yếu phẩm', Y = 'Y tế', C = 'Chốt đoàn';
    const seed = [
      ['Xe Dẫn Đoàn', 'Mitsubishi Triton', '51C-812.01', 'Anh Minh Quân', L, 's4', 'Dẫn đường, liên hệ chính quyền xã', 11.4370, 107.5890, 'nhan'],
      ['Xe Tiền Trạm', 'Ford Everest', '51K-421.02', 'Chị Lan Anh', L, 's4', 'Chuẩn bị bàn phát quà', 11.4020, 107.5300, 'nhan'],
      ['Xe Cứu Trợ 1', 'Toyota Hilux', '51D-335.03', 'Anh Hoàng Sơn', H, 's4', 'Chở 40 thùng quà', 11.3560, 107.4700, 'nhan'],
      ['Xe Cứu Trợ 2', 'Ford Ranger', '51D-609.04', 'Anh Tuấn Kiệt', H, 's3', 'Đổ xăng, kiểm tra lốp cả đoàn', 11.2050, 107.3600, 'nhan'],
      ['Xe Cứu Trợ 3', 'Toyota Fortuner', '51H-774.05', 'Chị Mỹ Linh', H, 's3', 'Mua nước uống cho đoàn', 11.2020, 107.3560, 'nhan'],
      ['Xe Y Tế', 'Pajero Sport', '51G-912.06', 'BS. Thanh Tâm', Y, 's5', 'Khám bệnh, phát thuốc', 11.1985, 107.3530, 'nhan'],
      ['Xe Cứu Trợ 4', 'Nissan Navara', '51C-208.07', 'Anh Quốc Việt', H, 's5', 'Chở 30 thùng quà', 11.1950, 107.3500, ''],
      ['Xe Truyền Thông', 'Kia Carnival', '51K-515.08', 'Anh Nhật Hào', H, 's4', 'Chụp ảnh buổi phát quà', null, null, 'nhan'],
      ['Xe Cứu Trợ 5', 'Mazda BT-50', '51D-882.09', 'Anh Trọng Nghĩa', H, 's5', 'Chở 25 thùng quà', null, null, ''],
      ['Xe Chốt Đoàn', 'Isuzu D-Max', '51C-990.10', 'Anh Hải Đăng', C, 's5', 'Đi cuối, hỗ trợ xe gặp sự cố', 11.0600, 107.2200, 'nhan']
    ];
    const data = { radioKey: 'xem-thu', trip: { tenDoan: 'Đoàn Xe Thiện Nguyện', ten: 'Phát quà Lâm Đồng', km: 230, ngay: '2027-01-16', ngayVe: '2027-01-17', nhan: true,
      gioiThieu: 'Đoàn mang quà Tết lên Bảo Lộc và Di Linh cho các em học sinh và bà con khó khăn. Mỗi xe chở một phần quà, tới nơi cả đoàn cùng khuân, cùng trao tận tay. Ai có xe, có sức hay chỉ muốn đi cùng đều được.',
      doanLo: 'Quà tặng đã mua và đóng gói sẵn\nChỗ nghỉ đêm ở Di Linh\nXe y tế đi cùng suốt chuyến',
      chuanBi: 'Xăng xe và phí đường của xe mình\nÁo ấm, trên đó buổi tối lạnh\nKiểm tra lốp, phanh trước khi đi đèo\nĐiện thoại sạc đầy và sạc dự phòng' }, route: [
      { id: 's1', name: 'TP.HCM', gio: '05:30', note: 'Tập trung, điểm danh, xếp quà lên xe', lat: 10.8230, lng: 106.6297 },
      { id: 's2', name: 'Dầu Giây', gio: '07:15', note: 'Nghỉ 30 phút, ăn sáng', lat: 10.9428, lng: 107.1403 },
      { id: 's3', name: 'Định Quán', gio: '08:45', note: 'Đổ xăng, kiểm tra xe trước khi lên đèo', lat: 11.1972, lng: 107.3519 },
      { id: 's4', name: 'Bảo Lộc', gio: '11:00', note: 'Tặng 100 phần quà cho học sinh tiểu học', qua: true, lat: 11.5480, lng: 107.8077 },
      { id: 's5', name: 'Di Linh', gio: '14:30', note: 'Tặng 80 phần quà ở nhà văn hoá, khám bệnh miễn phí', qua: true, lat: 11.5815, lng: 108.0764 }
    ], cars: [], spots: {}, steps: {}, phones: {}, signups: [
      { so: '0909100021', ten: 'Anh Thành Đạt', xe: 'Toyota Innova' }, { so: '0909100022', ten: 'Chị Ngọc Hân', xe: 'Mazda CX-5' }
    ], msgs: [
      ['truongdoan', 'Cả đoàn nghỉ ở Định Quán 15 phút, đổ xăng rồi lên đèo nhé.', 32], ['x5', 'Xe mình mua nước xong rồi, xe nào cần ghé lấy.', 21],
      ['x10', 'Xe chốt đoàn còn cách Định Quán khoảng 20 km.', 12], ['x1', 'Đường lên Bảo Lộc có sương, mọi người chạy chậm.', 4]
    ].map(([xe, noi, ago], i) => ({ id: 'm' + i, xe, noi, at: Date.now() - ago * 60000 })) };
    seed.forEach(([name, type, plate, leader, group, stop, task, lat, lng, got], i) => {
      const id = 'x' + (i + 1);
      const no = String(i + 1).padStart(2, '0');
      const car = { id, code: 'XT-' + no, name, type, plate, leader, group, stop, task };
      data.cars.push(car);
      if (lat) data.spots[id] = { lat, lng, at: Date.now() + 864e5 };   // dữ liệu mẫu không bị coi là cũ
      if (got) data.steps[id] = { viec: jobKey(car) };
      data.phones[id] = ['09091000' + no];
    });
    let listener = null, publicListener = null;
    let next = 100;
    const notes = {};
    let ready = false;
    const changed = async () => { data.cars.sort(byCode); if (listener) listener(data); if (publicListener) publicListener(view()); };
    const view = () => publicPart({ ...data.trip, hanhTrinh: data.route });
    return {
      demo: true,
      watchPublic(onData) { publicListener = onData; onData(view()); return () => { publicListener = null; }; },
      async signup(so, ten, xe) { data.signups = data.signups.filter((x) => x.so !== so).concat({ so, ten, xe }); await changed(); return true; },
      dropSignup(so) { data.signups = data.signups.filter((x) => x.so !== so); return changed(); },
      login: async (n) => n === '0909100000' ? 'admin' : Object.keys(data.phones).find((id) => data.phones[id].includes(n)) || null,
      leaderReady: async () => ready,
      leaderLogin: async () => (ready = true),
      watch(onData) { listener = onData; onData(data); return () => { listener = null; }; },
      sendSpot: async () => {},
      send(from, text) { data.msgs = data.msgs.concat({ id: 'm' + next++, xe: from, noi: text, at: Date.now() }); return changed(); },
      sendNote(from, note) {
        const am = 'a' + next++;
        notes[am] = note.text;
        data.msgs = data.msgs.concat({ id: 'm' + next++, xe: from, noi: '', am, giay: note.seconds, at: Date.now() });
        return changed();
      },
      note: async (id) => notes[id] || null,
      accept(car) { data.steps[car.id] = { viec: jobKey(car) }; return changed(); },
      saveCar(car, list, before, signup) {
        data.signups = data.signups.filter((x) => x.so !== signup);
        const id = car.id || 'x' + next++;
        data.cars = data.cars.filter((c) => c.id !== id).concat({ ...car, id });
        data.phones[id] = list;
        return changed();
      },
      deleteCar(id) {
        data.cars = data.cars.filter((c) => c.id !== id);
        delete data.spots[id];
        delete data.steps[id];
        delete data.phones[id];
        return changed();
      },
      saveTrip(fields) {
        Object.assign(data.trip, fields);
        if (fields.hanhTrinh) data.route = fields.hanhTrinh;
        return changed();
      }
    };
  }

  const exported = { phone, validPhone, phones, coords, mapsLink, roadKey, embedUrl, openUrl, packLine, unpackLine, findRoad, addressText, findAddress, withAddresses, km, place, age, nextCode, jobKey, accepted, status, publicPart, firebaseStore, demoStore };
  if (typeof module !== 'undefined') module.exports = exported;
  else root.Doan = exported;
})(typeof window !== 'undefined' ? window : globalThis);
