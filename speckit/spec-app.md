# Đặc tả bàn giao: App Đoàn Xe Thiện Nguyện

Cập nhật: 31/12/2026. Tài liệu này đủ để làm tiếp trên app Claude mà không cần lịch sử chat.

## 1. Mục tiêu
PWA mở bằng link, điều phối đoàn thiện nguyện khoảng 40 người đi 10 xe. Tối ưu cho điện thoại, mạng yếu, gói miễn phí.

- Repo: https://github.com/huyhitek-droid/doan-xe-thien-nguyen (nhánh `main`, public)
- Bản đang chạy: https://doan-xe-thien-nguyen.vercel.app
- Firebase project: `doan-xe-thien-nguyen` (Anonymous Auth + Firestore)

## 2. Vai trò
| Vai | Được làm |
|---|---|
| BTC / Trưởng đoàn | Ghim thông báo, sửa mọi xe, điều phối |
| Trưởng xe / Tài xế | Phát GPS, sửa xe mình, nói kênh Tài xế |
| Thành viên | Xem bản đồ và nhiệm vụ, nói kênh Cả đoàn, gửi ảnh |

Phân vai hiện chỉ ở giao diện, không được máy chủ kiểm soát.

## 3. Cấu trúc code
HTML, Tailwind (CDN) và JavaScript thuần, không có bước build.

| File | Nội dung |
|---|---|
| `index.html` | Giao diện 5 tab, trạng thái `state`, sự kiện |
| `sync.js` | Đồng bộ Firestore |
| `gps.js` | Chia sẻ GPS, tính tách đoàn |
| `profile.js` | Kiểm tra và lưu thông tin xe |
| `drive.js` | Hàng đợi ảnh (IndexedDB) và gửi lên Drive |
| `apps-script/Code.gs` | Nhận ảnh, lưu vào Drive |
| `firebase-config.js`, `drive-config.js` | Cấu hình |
| `firestore.rules` | Luật bảo mật |
| `sw.js` | Cache offline; đổi `CACHE_NAME` khi sửa file |
| `tests/` | Chạy `node --test tests/*.test.js` (14 test) |

## 4. Dữ liệu Firestore
```text
trips/{maChuyen}: broadcastText, sosAlert {vehicleId, type, note}
  vehicles/{id}:  code, name, plate, role, leader, phone, members[], maxPax,
                  checkedInPax, giftBoxes, status, lat, lng, gpsAt
  tasks/{id}:     vehicleId, title, done
  taskSwaps/{id}: type(task|gift), fromVehicleId, toVehicleId, taskId,
                  giftCount, reason, status(pending|accepted|rejected), time
  swapLog/{id}:   time, text
```
Mã chuyến nằm trong link `?trip=<mã>`; `?trip=new` tạo chuyến mới.

## 5. Tính năng đã có
- **Đồng bộ:** xe, điểm danh, trạng thái, nhiệm vụ, đổi/san quà, ghim, SOS, GPS. Đã thử thật bằng hai trình duyệt: thông báo ghim, điểm danh, xác nhận san quà.
- **Bàn giao:** xác nhận hai chiều bằng transaction (cần mạng), không chuyển quà hai lần.
- **GPS:** kiểm tra mỗi 30 giây; gửi khi đi từ 100 m hoặc 2 phút một lần. Mất tín hiệu sau 3 phút. Cảnh báo tách đoàn từ 2 km so với xe đầu `v01`.
- **Sửa xe:** tên, biển số, trưởng xe, điện thoại, thành viên, số chỗ 1–7.
- **Ảnh Drive:** code đã xong, **chưa cấu hình**. Chỉ ảnh, tối đa 25 MB, mỗi điểm dừng một thư mục.

## 6. Việc còn lại
1. Bật kho ảnh: làm theo `DRIVE.md`, điền `drive-config.js`.
2. Thử trên điện thoại thật (Android và iPhone): GPS, đồng bộ, mất sóng, gửi ảnh.
3. Bộ đàm giữa các máy (FR-03 trong `spec.md`): hiện ghi âm chỉ phát trên máy mình; cần lưu trữ âm thanh, khoá mic mỗi kênh, tự xoá sau 48 giờ.
4. Lộ trình thật: điểm dừng đang cố định trong `index.html` (`ROUTE_STOPS`).
5. Phân quyền phía máy chủ và tham gia bằng mã PIN.

## 7. Giới hạn cần biết
- Ai có link mời đều đọc và sửa được dữ liệu chuyến, gồm số điện thoại.
- Trình duyệt ngừng phát GPS khi tắt màn hình hoặc chuyển app.
- Gói Spark giới hạn 50.000 lượt đọc và 20.000 lượt ghi mỗi ngày; theo dõi mục Usage.
- Dữ liệu ban đầu là mẫu (tên, biển số, số điện thoại giả); phải sửa trước chuyến thật.
- Ảnh hiển thị trong app chỉ là ảnh gửi từ máy đó.

## 8. Quy tắc khi phát triển
- Tuân thủ `constitution.md`.
- Không đưa mã chuyến, `TRIP_CODE` hay khoá riêng vào repo.
- Chuỗi từ máy khác phải được làm sạch trước khi chèn vào HTML.
- Chạy test trước khi push; hỏi chủ dự án trước khi đưa lên bản đang chạy.
