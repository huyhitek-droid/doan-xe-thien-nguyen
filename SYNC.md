# Bật đồng bộ cả đoàn (khoảng 5 phút)

1. Vào https://console.firebase.google.com -> **Add project** (gói Spark miễn phí, có thể tắt Analytics).
2. **Authentication** -> Get started -> Sign-in method -> bật **Anonymous**.
3. **Firestore Database** -> Create database -> chọn vùng `asia-southeast1` -> Production mode.
4. Tab **Rules** -> dán nội dung file `firestore.rules` -> **Publish**.
5. **Project settings** -> Your apps -> biểu tượng Web `</>` -> đăng ký app -> copy khối `firebaseConfig`.
6. Dán vào `firebase-config.js`: `window.FIREBASE_CONFIG = { apiKey: "...", ... };` rồi đưa lên lại.
7. Trưởng đoàn mở app với đuôi `?trip=new`. Thanh địa chỉ sẽ đổi thành link mời; gửi đúng link đó cho cả đoàn.

## Thông tin xe
BTC (hoặc Trưởng xe với xe của mình) bấm "Sửa" ở tab Đoàn. Chưa bật đồng bộ thì dữ liệu chỉ lưu trên máy đó.
Khi tạo chuyến mới bằng `?trip=new`, thông tin đã nhập trên máy trưởng đoàn được đưa lên cho cả đoàn.

## Giới hạn
- Đồng bộ: xe, điểm danh, trạng thái, nhiệm vụ, đổi/san quà, thông báo ghim, SOS, vị trí GPS.
- Chưa đồng bộ: tin thoại, ảnh.
- GPS: chỉ máy Trưởng xe bấm "Chia sẻ GPS xe tôi"; trình duyệt ngừng phát khi tắt màn hình hoặc chuyển app.
- Gói Spark miễn phí giới hạn 50.000 lượt đọc/ngày. Nhiều máy mở app liên tục khi xe đang chạy có thể vượt mức; theo dõi mục Usage trong Firebase.
- Ai có link mời đều xem và sửa được mọi thứ; vai trò BTC/Trưởng xe chỉ là giao diện. Chỉ gửi link trong nhóm của đoàn.
- Xác nhận/từ chối bàn giao cần có mạng.
