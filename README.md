# Đoàn Xe Thiện Nguyện — GitHub Pages PWA (10 xe · ~40 người)

Bộ mã nguồn sẵn sàng xuất lên **GitHub Pages** để lấy link `https://<ten-github>.github.io/<ten-repo>/` gửi cho cả đoàn mở thử và cài thành app trên điện thoại.

## Cách đưa lên GitHub Pages (không cần gõ lệnh)
1. Giải nén file zip này.
2. Đăng nhập [GitHub](https://github.com/new) -> Tạo repo mới (chọn **Public**, đặt tên ví dụ `doan-xe-thien-nguyen`).
3. Bấm **uploading an existing file** -> Kéo thả toàn bộ các file bên trong thư mục này (`index.html`, `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png`, `README.md`, thư mục `speckit/`) vào -> Bấm **Commit changes**.
4. Vào **Settings** -> **Pages** -> Mục **Build and deployment** -> Chọn **Deploy from a branch** -> Branch `main` / `/ (root)` -> Bấm **Save**.
5. Đợi ~1 phút rồi mở link `https://<ten-github>.github.io/doan-xe-thien-nguyen/` và gửi cho cả đoàn.

## Cách cài lên màn hình chính điện thoại
- **iPhone (Safari):** Bấm nút Chia sẻ -> **Thêm vào MH chính**.
- **Android (Chrome):** Bấm menu 3 chấm -> **Cài đặt ứng dụng / Thêm vào màn hình chính**.

## Lưu ý
- Đây là **bản mẫu giao diện (chưa nối database chung)**. Các thay đổi chỉ lưu cục bộ trên từng máy.
- Thư mục `speckit/` chứa sẵn `constitution.md`, `spec.md`, `plan.md`, `tasks.md` để clone về mở trên Google Antigravity và nối **Firebase Firestore + Google Drive chung** khi chạy thật.
