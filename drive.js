// Hàng đợi ảnh: giữ trong IndexedDB cho tới khi Drive báo đã nhận.
(function (root) {
  const MAX_BYTES = 25 * 1024 * 1024;

  function createQueue({ store, send, isOnline, onSent, onError }) {
    let running = null;
    async function drain() {
      for (const item of await store.all()) {
        if (!isOnline()) return;
        let result;
        try { result = await send(item); } catch (e) { result = { ok: false, error: 'network' }; }
        if (!result.ok) {
          onError(result.error, item);
          // Ảnh hỏng riêng nó thì bỏ qua để ảnh sau vẫn được gửi.
          if (result.error === 'size' || result.error === 'type') continue;
          return;
        }
        await store.remove(item.id);
        onSent(item);
      }
    }
    return {
      add: (item) => store.put(item),
      flush() {
        if (!running) running = drain().finally(() => { running = null; });
        return running;
      }
    };
  }

  function idbStore(indexedDB) {
    const open = () => new Promise((resolve, reject) => {
      const req = indexedDB.open('convoy-media', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('queue', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const run = async (mode, action) => {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('queue', mode);
        const req = action(tx.objectStore('queue'));
        tx.oncomplete = () => { db.close(); resolve(req.result); };
        tx.onabort = tx.onerror = () => { db.close(); reject(tx.error); };
      });
    };
    return {
      all: () => run('readonly', (s) => s.getAll()),
      put: (item) => run('readwrite', (s) => s.put(item)),
      remove: (id) => run('readwrite', (s) => s.delete(id))
    };
  }

  const toBase64 = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

  // Content-Type text/plain để trình duyệt không gửi preflight mà Apps Script không xử lý được.
  async function upload(url, code, item) {
    const { blob, ...meta } = item;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...meta, code, mime: blob.type, data: await toBase64(blob) })
    });
    return res.json();
  }

  const exported = { createQueue, idbStore, upload, MAX_BYTES };
  if (typeof module !== 'undefined') module.exports = exported;
  else root.ConvoyDrive = exported;
})(typeof window !== 'undefined' ? window : globalThis);
