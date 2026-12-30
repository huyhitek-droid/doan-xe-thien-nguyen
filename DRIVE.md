# Bật kho ảnh Google Drive chung

1. Trên Google Drive, tạo thư mục cho chuyến đi. Mở thư mục, chép phần ID ở cuối địa chỉ (sau `/folders/`).
2. Vào https://script.google.com -> **New project** -> dán toàn bộ `apps-script/Code.gs`.
3. **Project Settings** -> **Script Properties**, thêm:
   - `FOLDER_ID`: ID ở bước 1.
   - `TRIP_CODE`: mã bí mật ít nhất 16 ký tự chữ và số. Nếu đã bật đồng bộ, dùng đúng phần sau `?trip=` của link mời.
4. **Deploy** -> **New deployment** -> loại **Web app** -> Execute as: **Me**, Who has access: **Anyone** -> cấp quyền -> chép URL kết thúc bằng `/exec`.
5. Dán vào `drive-config.js`: `uploadUrl` là URL trên, `folderUrl` là link thư mục. Đưa app lên lại.
6. Để cả đoàn tải ảnh, chia sẻ thư mục trong Drive (quyền Người xem) cho những người cần.

## Lưu ý
- Chỉ nhận ảnh, tối đa 25 MB mỗi ảnh. Ảnh được gửi nguyên bản.
- Ảnh tính vào dung lượng Drive của người tạo script.
- Ảnh chờ mạng nằm trong máy và được gửi khi app đang mở và có sóng.
- App chỉ hiện ảnh đang chờ và ảnh vừa gửi từ máy đó; ảnh của cả đoàn xem trong thư mục Drive.
- URL `/exec` nằm công khai trong mã nguồn; `TRIP_CODE` là thứ chặn người lạ gửi ảnh, đừng ghi mã này vào file nào trên repo.
