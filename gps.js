// Chia sẻ GPS của xe và tính khoảng cách tách đoàn. Tách khỏi giao diện để kiểm thử được.
(function (root) {
  const STALE_MS = 3 * 60 * 1000;   // quá 3 phút không có toạ độ thì coi là mất tín hiệu
  const SEND_EVERY_MS = 30 * 1000;  // kiểm tra vị trí mỗi 30 giây
  const HEARTBEAT_MS = 2 * 60 * 1000;

  const isLive = (v, now) => !!v.gpsAt && now - v.gpsAt < STALE_MS;

  // mode: 'demo' chưa xe nào có GPS thật; 'waiting' chưa đủ dữ liệu; 'live' tính trên xe đang phát.
  function gapStats(vehicles, distanceKm, now) {
    const lead = vehicles[0];
    const real = vehicles.some((v) => v.gpsAt);
    const pool = real ? vehicles.filter((v) => isLive(v, now)) : vehicles;
    const mode = !real ? 'demo' : pool.includes(lead) && pool.length > 1 ? 'live' : 'waiting';
    let farthest = lead;
    let maxGap = 0;
    if (mode !== 'waiting') {
      for (const v of pool) {
        const km = distanceKm(lead.lat, lead.lng, v.lat, v.lng);
        if (km > maxGap) { maxGap = km; farthest = v; }
      }
    }
    return { mode, lead, farthest, maxGap, liveCount: pool.length };
  }

  // Chỉ gửi khi xe đã đi từ 100 m hoặc đến hạn báo "vẫn còn đây", để tiết kiệm lượt đọc/ghi.
  function shouldSend(last, next, distanceKm) {
    return !last || next.gpsAt - last.gpsAt >= HEARTBEAT_MS || distanceKm(last.lat, last.lng, next.lat, next.lng) >= 0.1;
  }

  const ROUGH_M = 1000;             // lệch hơn 1 km thì không gửi, nhưng phải báo cho người dùng biết

  function createSharer({ geolocation, distanceKm, onPosition, onError, onRough }) {
    let timer = null;
    let last = null;
    let session = 0;
    function read(current) {
      geolocation.getCurrentPosition(
        ({ coords }) => {
          if (current !== session) return;
          if (coords.accuracy > ROUGH_M) { if (onRough) onRough(coords.accuracy); return; }
          const next = { lat: coords.latitude, lng: coords.longitude, gpsAt: Date.now() };
          if (!shouldSend(last, next, distanceKm)) return;
          last = next;
          onPosition(next);
        },
        (err) => { if (current === session) onError(err); },
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
      );
    }
    return {
      get active() { return timer !== null; },
      start() {
        if (timer !== null) return;
        const current = ++session;
        read(current);
        timer = setInterval(() => read(current), SEND_EVERY_MS);
      },
      stop() {
        clearInterval(timer);
        timer = null;
        last = null;
        session++;
      }
    };
  }

  const exported = { gapStats, shouldSend, isLive, createSharer };
  if (typeof module !== 'undefined') module.exports = exported;
  else root.ConvoyGps = exported;
})(typeof window !== 'undefined' ? window : globalThis);
