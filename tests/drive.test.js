const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const { createQueue } = require('../drive.js');

function memoryQueue(send, online = () => true) {
  const items = new Map();
  const errors = [];
  const queue = createQueue({
    store: { all: async () => [...items.values()], put: async (i) => items.set(i.id, i), remove: async (id) => items.delete(id) },
    send, isOnline: online, onSent() {}, onError: (e) => errors.push(e)
  });
  return { queue, items, errors };
}

test('rớt mạng thì giữ ảnh, có mạng thì gửi', async () => {
  let ok = false;
  const { queue, items } = memoryQueue(async () => { if (!ok) throw new Error('offline'); return { ok: true }; });
  await queue.add({ id: 'a' });
  await queue.flush();
  assert.equal(items.size, 1);
  ok = true;
  await queue.flush();
  assert.equal(items.size, 0);
});

test('một ảnh quá lớn không chặn ảnh sau', async () => {
  const { queue, items } = memoryQueue(async (i) => i.id === 'big' ? { ok: false, error: 'size' } : { ok: true });
  await queue.add({ id: 'big' });
  await queue.add({ id: 'small' });
  await queue.flush();
  assert.deepEqual([...items.keys()], ['big']);
});

test('Apps Script: kiểm tra mã chuyến và không lưu trùng', () => {
  const files = new Set();
  const iterator = (found) => ({ hasNext: () => found, next: () => folder });
  const folder = {
    getFoldersByName: () => iterator(false), createFolder: () => folder,
    getFilesByName: (n) => iterator(files.has(n)), createFile: (b) => files.add(b.name)
  };
  const ctx = vm.createContext({
    console,
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => ({ TRIP_CODE: 'secret', FOLDER_ID: 'f' })[k] }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    DriveApp: { getFolderById: () => folder },
    Utilities: { base64Decode: (d) => d, newBlob: (d, m, name) => ({ name }) },
    ContentService: { MimeType: {}, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) }
  });
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8'), ctx);
  const post = (extra) => ctx.doPost({ postData: { contents: JSON.stringify({ code: 'secret', mime: 'image/jpeg', data: 'aaaa', id: '1', name: 'a.jpg', vehicleCode: 'X01', stopName: 'Bảo Lộc', ...extra }) } });
  assert.equal(post({ code: 'sai' }).error, 'code');
  assert.equal(post({ mime: 'text/html' }).error, 'type');
  assert.equal(post().ok, true);
  assert.equal(post().ok, true);
  assert.equal(files.size, 1);
});
