// Đồng bộ dữ liệu dùng chung qua Firestore. Vị trí xe (lat/lng), ảnh và tin thoại chưa đồng bộ.
(function (root) {
  const FIELDS = {
    vehicles: ['code', 'name', 'plate', 'role', 'leader', 'phone', 'members', 'maxPax', 'checkedInPax', 'giftBoxes', 'status', 'lat', 'lng', 'gpsAt'],
    tasks: ['vehicleId', 'title', 'done'],
    taskSwaps: ['type', 'fromVehicleId', 'toVehicleId', 'taskId', 'giftCount', 'reason', 'status', 'time'],
    swapLog: ['time', 'text']
  };
  const NUMBERS = ['maxPax', 'checkedInPax', 'giftBoxes', 'giftCount', 'lat', 'lng', 'gpsAt'];

  // Dữ liệu từ máy khác được app chèn vào innerHTML nên phải bỏ ký tự HTML.
  function clean(value) {
    if (typeof value === 'string') return value.replace(/</g, '‹').replace(/>/g, '›').replace(/["'`]/g, '’');
    if (Array.isArray(value)) return value.map(clean);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v)]));
    }
    return value;
  }

  function pick(name, item) {
    const out = {};
    for (const f of FIELDS[name]) if (item[f] !== undefined) out[f] = item[f];
    return out;
  }

  function incoming(name, data) {
    const out = pick(name, clean(data));
    for (const f of NUMBERS) if (f in out) out[f] = Number(out[f]) || 0;
    if (name === 'vehicles' && 'status' in out && !['ready', 'moving', 'arrived', 'issue'].includes(out.status)) out.status = 'ready';
    return out;
  }

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function createSync({ db, tripId, state, onChange, onError }) {
    const trip = db.collection('trips').doc(tripId);
    const base = { trip: {}, vehicles: {}, tasks: {}, taskSwaps: {}, swapLog: {} };
    const tripFields = () => ({ broadcastText: state.broadcastText, sosAlert: state.sosAlert });
    let ready = false;

    // Ghi những gì máy này vừa đổi, chỉ ghi đúng trường đã đổi.
    function flush() {
      if (!ready) return;
      for (const name of Object.keys(FIELDS)) {
        state[name].forEach((item) => {
          if (!item.id) item.id = 'log' + Date.now() + Math.random().toString(36).slice(2, 7);
          const now = pick(name, item);
          const old = base[name][item.id];
          const diff = {};
          for (const k of Object.keys(now)) if (!old || !same(old[k], now[k])) diff[k] = now[k];
          if (!Object.keys(diff).length) return;
          base[name][item.id] = JSON.parse(JSON.stringify(now));
          trip.collection(name).doc(item.id).set(diff, { merge: true }).catch(onError);
        });
      }
      const now = tripFields();
      const diff = {};
      for (const k of Object.keys(now)) if (!same(base.trip[k], now[k])) diff[k] = now[k];
      if (Object.keys(diff).length) {
        Object.assign(base.trip, JSON.parse(JSON.stringify(diff)));
        trip.set(diff, { merge: true }).catch(onError);
      }
    }

    function applyCollection(name, docs) {
      const byId = new Map(state[name].map((x) => [x.id, x]));
      const next = docs.map((doc) => {
        const data = incoming(name, doc.data());
        base[name][doc.id] = JSON.parse(JSON.stringify(data));
        return Object.assign(byId.get(doc.id) || { id: doc.id, lat: 11.1972, lng: 107.3519 }, data);
      });
      next.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
      if (name === 'taskSwaps' || name === 'swapLog') next.reverse();
      state[name].splice(0, state[name].length, ...next);
    }

    function applyTrip(data) {
      if (!data) return;
      if (typeof data.broadcastText === 'string') state.broadcastText = clean(data.broadcastText);
      const sos = data.sosAlert ? clean(data.sosAlert) : null;
      state.sosAlert = sos && state.vehicles.some((v) => v.id === sos.vehicleId) ? sos : null;
      base.trip = JSON.parse(JSON.stringify(tripFields()));
    }

    // Chuyến mới: đưa dữ liệu mẫu hiện có lên một lần duy nhất.
    async function seed() {
      state.swapLog.forEach((entry, i) => { if (!entry.id) entry.id = 'log0' + i; });
      await db.runTransaction(async (tx) => {
        if ((await tx.get(trip)).exists) return;
        tx.set(trip, tripFields());
        for (const name of Object.keys(FIELDS)) {
          state[name].forEach((item) => tx.set(trip.collection(name).doc(item.id), pick(name, item)));
        }
      });
    }

    async function start() {
      try {
        await seed();
      } catch (err) {
        // Mất mạng thì vẫn nghe dữ liệu đã lưu trong máy.
        if (err.code !== 'unavailable') throw err;
      }
      const names = Object.keys(FIELDS);
      const waiting = new Set([...names, 'trip']);
      let tripData = null;
      // start() chỉ xong khi dữ liệu đã tải; trước đó flush() chưa ghi được gì.
      let done;
      const firstLoad = new Promise((resolve) => { done = resolve; });
      const loaded = (name) => {
        waiting.delete(name);
        if (waiting.size) return;
        applyTrip(tripData);
        ready = true;
        onChange();
        done();
      };
      names.forEach((name) => trip.collection(name).onSnapshot((snap) => {
        // Bộ nhớ đệm rỗng lúc mất mạng không được phép xoá dữ liệu trên màn hình.
        if (snap.empty && snap.metadata && snap.metadata.fromCache) return;
        flush();
        applyCollection(name, snap.docs);
        loaded(name);
      }, onError));
      trip.onSnapshot((snap) => {
        if (!snap.exists) return;
        flush();
        tripData = snap.data();
        loaded('trip');
      }, onError);
      await firstLoad;
    }

    // Xác nhận/từ chối chạy trong transaction để hai máy bấm cùng lúc không chuyển quà hai lần.
    function resolveSwap(swapId, accept, time) {
      const swapRef = trip.collection('taskSwaps').doc(swapId);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(swapRef);
        const sw = snap.exists ? snap.data() : null;
        if (!sw || sw.status !== 'pending') return 'stale';
        if (!accept) {
          tx.update(swapRef, { status: 'rejected' });
          return 'rejected';
        }
        const fromRef = trip.collection('vehicles').doc(sw.fromVehicleId);
        const toRef = trip.collection('vehicles').doc(sw.toVehicleId);
        const from = (await tx.get(fromRef)).data();
        const to = (await tx.get(toRef)).data();
        let text;
        if (sw.type === 'gift') {
          if (!(sw.giftCount > 0) || sw.giftCount > from.giftBoxes) return 'not-enough';
          tx.update(fromRef, { giftBoxes: from.giftBoxes - sw.giftCount });
          tx.update(toRef, { giftBoxes: to.giftBoxes + sw.giftCount });
          text = `${from.code} → ${to.code}: Đã san ${sw.giftCount} thùng quà`;
        } else {
          const taskRef = trip.collection('tasks').doc(sw.taskId);
          const task = (await tx.get(taskRef)).data();
          if (!task || task.vehicleId !== sw.fromVehicleId) return 'stale';
          tx.update(taskRef, { vehicleId: sw.toVehicleId });
          text = `${from.code} → ${to.code}: Đã chuyển "${task.title}"`;
        }
        tx.update(swapRef, { status: 'accepted' });
        tx.set(trip.collection('swapLog').doc('log' + Date.now() + swapId), { time, text });
        return 'accepted';
      });
    }

    return { start, flush, resolveSwap };
  }

  function boot({ state, onChange, toast }) {
    const api = { active: false, flush() {}, resolveSwap: null };
    if (!root.FIREBASE_CONFIG || !root.firebase) return api;

    const url = new URL(location.href);
    const fromInput = (text) => (String(text || '').match(/(?:trip=)?([A-Za-z0-9]{16,})\s*$/) || [])[1];
    const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    const param = url.searchParams.get('trip');
    let tripId = param === 'new' ? newCode() : fromInput(param) || localStorage.getItem('tripId');
    if (!tripId) tripId = fromInput(prompt('Dán link mời của chuyến đi (bỏ trống để xem thử, không đồng bộ):'));
    if (!tripId) return api;
    localStorage.setItem('tripId', tripId);
    url.searchParams.set('trip', tripId);
    history.replaceState(null, '', url);

    const onError = (err) => {
      console.error(err);
      toast('Lỗi đồng bộ: ' + (err.code || err.message));
    };
    root.firebase.initializeApp(root.FIREBASE_CONFIG);
    const db = root.firebase.firestore();
    api.active = true;
    toast('Đang kết nối đồng bộ, chờ giây lát…');
    db.enablePersistence({ synchronizeTabs: true }).catch(() => {})
      .then(() => root.firebase.auth().signInAnonymously())
      .then(() => {
        const sync = createSync({ db, tripId, state, onChange, onError });
        api.flush = sync.flush;
        api.resolveSwap = sync.resolveSwap;
        return sync.start();
      })
      .then(() => toast('Đã bật đồng bộ cả đoàn'))
      .catch(onError);
    return api;
  }

  const exported = { createSync, boot, clean };
  if (typeof module !== 'undefined') module.exports = exported;
  else root.ConvoySync = exported;
})(typeof window !== 'undefined' ? window : globalThis);
