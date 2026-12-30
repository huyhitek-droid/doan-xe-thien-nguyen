// Nhận ảnh từ app và lưu vào thư mục Drive chung, mỗi điểm dừng một thư mục con.
// Script Properties cần có: FOLDER_ID, TRIP_CODE.
const MAX_BYTES = 25 * 1024 * 1024;

function doPost(e) {
  try {
    const props = PropertiesService.getScriptProperties();
    const body = JSON.parse(e.postData.contents);
    const code = props.getProperty('TRIP_CODE');
    if (!code || body.code !== code) return reply({ ok: false, error: 'code' });
    if (!/^image\//.test(body.mime)) return reply({ ok: false, error: 'type' });
    if (!body.data || body.data.length * 3 / 4 > MAX_BYTES) return reply({ ok: false, error: 'size' });

    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      const root = DriveApp.getFolderById(props.getProperty('FOLDER_ID'));
      const folderName = safe(body.stopName) || 'Khac';
      const found = root.getFoldersByName(folderName);
      const folder = found.hasNext() ? found.next() : root.createFolder(folderName);
      // Tên có mã ảnh: gửi lại sau khi rớt mạng không tạo bản trùng.
      const name = [safe(body.vehicleCode), safe(body.id), safe(body.name)].join('_');
      if (!folder.getFilesByName(name).hasNext()) {
        folder.createFile(Utilities.newBlob(Utilities.base64Decode(body.data), body.mime, name));
      }
    } finally {
      lock.releaseLock();
    }
    return reply({ ok: true });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'server' });
  }
}

function safe(s) {
  return String(s || '').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80);
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
