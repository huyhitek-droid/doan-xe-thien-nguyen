// Bộ đàm: phát tiếng ngay trong lúc nói, không lưu lại. Mỗi 1/4 giây tiếng nói là một gói nhỏ,
// đi qua Firebase Realtime Database và bị xoá ngay sau khi nói xong.
(function (root) {
  const RATE = 8000;           // như tiếng điện thoại: nhẹ, đủ nghe rõ khi sóng yếu
  const PACKET = RATE / 4;
  const MAX_TALK = 30;         // giây mỗi lần nói
  const HOLD_MS = (MAX_TALK + 5) * 1000; // quá hạn này thì coi như người nói đã rớt mạng, nhả kênh

  // ---- Nén IMA ADPCM: 4 bit mỗi mẫu, tự viết nên iPhone và Android đều đọc được như nhau ----
  const STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
  const MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function advance(st, code) {
    const step = STEPS[st.index];
    let diff = step >> 3;
    if (code & 4) diff += step;
    if (code & 2) diff += step >> 1;
    if (code & 1) diff += step >> 2;
    st.value = clamp(st.value + (code & 8 ? -diff : diff), -32768, 32767);
    st.index = clamp(st.index + MOVE[code & 7], 0, 88);
  }
  // Đầu mỗi gói ghi sẵn trạng thái, nên mất một gói không làm hỏng các gói sau.
  function encode(pcm, st) {
    const out = new Uint8Array(4 + Math.ceil(pcm.length / 2));
    new DataView(out.buffer).setInt16(0, st.value);
    out[2] = st.index;
    out[3] = pcm.length & 1;
    for (let i = 0; i < pcm.length; i++) {
      let step = STEPS[st.index];
      let diff = pcm[i] - st.value;
      let code = 0;
      if (diff < 0) { code = 8; diff = -diff; }
      if (diff >= step) { code |= 4; diff -= step; }
      step >>= 1;
      if (diff >= step) { code |= 2; diff -= step; }
      step >>= 1;
      if (diff >= step) code |= 1;
      advance(st, code);
      out[4 + (i >> 1)] |= i & 1 ? code << 4 : code;
    }
    return out;
  }
  function decode(bytes) {
    if (bytes.length < 5 || bytes[2] > 88) return new Float32Array(0);
    const st = { value: new DataView(bytes.buffer, bytes.byteOffset).getInt16(0), index: bytes[2] };
    const out = new Float32Array((bytes.length - 4) * 2 - (bytes[3] & 1));
    for (let i = 0; i < out.length; i++) {
      const b = bytes[4 + (i >> 1)];
      advance(st, i & 1 ? b >> 4 : b & 15);
      out[i] = st.value / 32768;
    }
    return out;
  }
  const toText = (bytes) => btoa(String.fromCharCode(...bytes));
  const fromText = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

  // Đổi tiếng micro (44100 hoặc 48000 mẫu/giây) về 8000 rồi cắt thành gói.
  function packer(rate, onPacket) {
    const ratio = rate / RATE;
    const st = { value: 0, index: 0 };
    let sum = 0, n = 0, pos = 0, buf = [];
    const flush = () => { if (buf.length) { const b = buf; buf = []; onPacket(toText(encode(b, st))); } };
    return {
      push(samples) {
        for (const x of samples) {
          sum += x; n++; pos++;
          if (pos < ratio) continue;
          pos -= ratio;
          buf.push(clamp(Math.round(sum / n * 32767), -32768, 32767));
          sum = n = 0;
          if (buf.length === PACKET) flush();
        }
      },
      flush
    };
  }

  const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

  // ---- Đường truyền: kenh/{khoá}/noi là người đang nói, kenh/{khoá}/goi/{lần nói} là các gói tiếng ----
  function firebaseLink({ rtdb, serverTime, now = Date.now, wait = 5000, clear = 5000 }) {
    let offset = 0;
    rtdb.ref('.info/serverTimeOffset').on('value', (s) => { offset = s.val() || 0; });
    const live = (t) => !!t && now() + offset - t.at < HOLD_MS;
    return {
      // Xin kênh. Trả về { busy: xe } nếu xe khác đang nói.
      async claim(key, xe) {
        const floor = rtdb.ref(`kenh/${key}/noi`);
        const lan = newKey();
        const goi = rtdb.ref(`kenh/${key}/goi/${lan}`);
        let late = false, timer;
        const ask = floor.transaction((cur) => (late || live(cur) ? undefined : { xe, lan, at: serverTime() }), undefined, false);
        const res = await Promise.race([ask, new Promise((_, no) => {
          timer = setTimeout(() => { late = true; no(Object.assign(new Error('timeout'), { code: 'timeout' })); }, wait);
        })]).finally(() => clearTimeout(timer));
        if (!res.committed) return { busy: (res.snapshot.val() || {}).xe || '' };
        floor.onDisconnect().remove();
        goi.onDisconnect().remove();
        let i = 0;
        return {
          lan,
          send: (text) => goi.child(String(i++).padStart(4, '0')).set(text),
          end() {
            floor.onDisconnect().cancel();
            const done = floor.remove();
            setTimeout(() => goi.remove().then(() => goi.onDisconnect().cancel()).catch(() => {}), clear);
            return done;
          }
        };
      },
      listen(key, { start, packet, end, error }) {
        const floor = rtdb.ref(`kenh/${key}/noi`);
        let current = null, goi = null;
        const hang = () => { const g = goi; goi = null; if (g) setTimeout(() => g.off(), 3000); };
        const on = (s) => {
          const t = s.val();
          if (current && (!t || t.lan !== current)) { current = null; hang(); end(); }
          if (t && live(t) && t.lan !== current) {
            current = t.lan;
            start(t.xe, t.lan);
            goi = rtdb.ref(`kenh/${key}/goi/${t.lan}`);
            goi.on('child_added', (p) => packet(p.val(), t.lan), error);
          }
        };
        floor.on('value', on, error);
        return () => { floor.off('value', on); if (goi) goi.off(); };
      }
    };
  }

  // Bản xem thử: không có máy khác, nên một xe mẫu "đáp lại" bằng chính tiếng vừa nói.
  function demoLink() {
    let hear = null;
    return {
      async claim() {
        const said = [];
        return {
          lan: newKey(),
          send: async (t) => { said.push(t); },
          async end() {
            const h = hear;
            if (!h || !said.length) return;
            const lan = newKey();
            setTimeout(() => {
              if (hear !== h) return;
              h.start('x5', lan);
              said.forEach((t, i) => setTimeout(() => h.packet(t, lan), i * 250));
              setTimeout(() => h.end(), said.length * 250);
            }, 900);
          }
        };
      },
      listen(key, h) { hear = h; return () => { hear = null; }; }
    };
  }

  // ---- Loa và micro ----
  let ctx = null;
  const session = (type) => { try { navigator.audioSession.type = type; } catch (e) {} }; // iPhone: vẫn kêu khi gạt im lặng
  // Phải gọi ngay lúc người dùng bấm nút thì trình duyệt mới cho phát tiếng.
  function unlock() {
    if (!ctx) ctx = new (root.AudioContext || root.webkitAudioContext)();
    return ctx.resume();
  }
  function player() {
    let at = 0;
    let nodes = [];
    return {
      play(text) {
        const pcm = decode(fromText(text));
        if (!ctx || !pcm.length) return;
        const buf = ctx.createBuffer(1, pcm.length, RATE);
        buf.copyToChannel(pcm, 0);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        // Để dành 0,35 giây cho lúc sóng chập chờn.
        if (at < ctx.currentTime + .02) at = ctx.currentTime + .35;
        src.start(at);
        at += buf.duration;
        nodes.push(src);
        src.onended = () => { nodes = nodes.filter((x) => x !== src); };
      },
      left: () => ctx ? Math.max(0, at - ctx.currentTime) : 0,
      stop() { nodes.forEach((x) => { try { x.stop(); } catch (e) {} }); nodes = []; at = 0; }
    };
  }
  const WORKLET = `registerProcessor('thu-tieng', class extends AudioWorkletProcessor {
    constructor() { super(); this.b = new Float32Array(1024); this.n = 0; }
    process(inputs) {
      const x = inputs[0][0];
      if (x) for (let i = 0; i < x.length; i++) { this.b[this.n++] = x[i]; if (this.n === 1024) { this.port.postMessage(this.b.slice()); this.n = 0; } }
      return true;
    }
  });`;
  let loaded = null;
  async function capture(onPacket) {
    session('play-and-record');
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      await unlock();
      if (!loaded) {
        const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
        loaded = ctx.audioWorklet.addModule(url).catch((e) => { loaded = null; throw e; });
      }
      await loaded;
    } catch (e) {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      session('playback');
      throw e;
    }
    const pack = packer(ctx.sampleRate, onPacket);
    const src = ctx.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(ctx, 'thu-tieng', { numberOfOutputs: 1 });
    const mute = ctx.createGain();
    mute.gain.value = 0;           // giữ nút chạy nhưng không dội tiếng mình ra loa
    node.port.onmessage = (e) => pack.push(e.data);
    src.connect(node).connect(mute).connect(ctx.destination);
    return () => {
      node.port.onmessage = null;
      src.disconnect(); node.disconnect(); mute.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      session('playback');
      pack.flush();
    };
  }
  // Tiếng mẫu cho bản xem thử khi không có micro.
  function fakeCapture(onPacket) {
    const pack = packer(RATE, onPacket);
    let n = 0;
    const add = () => pack.push(Float32Array.from({ length: PACKET }, () => { n++; return .25 * Math.sin(n * 2 * Math.PI * (n % 4000 < 2000 ? 520 : 660) / RATE); }));
    add();
    const t = setInterval(add, 250);
    return () => { clearInterval(t); pack.flush(); };
  }

  const exported = { RATE, MAX_TALK, encode, decode, toText, fromText, packer, newKey, firebaseLink, demoLink, unlock, session, player, capture, fakeCapture };
  if (typeof module !== 'undefined') module.exports = exported;
  else root.BoDam = exported;
})(typeof window !== 'undefined' ? window : globalThis);
