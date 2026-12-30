# Tasks — Lộ trình triển khai (theo Spec Kit)

## Phase 0 — Khởi tạo & Khóa đặc tả
- [x] T01: Hoàn thành `constitution.md`, `spec.md`, `plan.md`, `tasks.md`.
- [x] T02: Dựng bản mẫu giao diện PWA tương tác (`charity-convoy-app.html`) để đoàn test luồng thao tác thực tế trên điện thoại.

## Phase 1 — Hạ tầng & MVP dùng được ngay
- [ ] T03: Tạo project Firebase (Spark), cấu hình Firestore + Anonymous Auth + Security Rules theo `tripId` và vai trò (`btc` / `driver` / `member`).
- [ ] T04: Xây màn hình tham gia chuyến đi bằng Mã PIN + chọn Xe (`Xe 01` -> `Xe 10`) và vai trò cá nhân.
- [ ] T05: Triển khai module **Bản đồ 10 xe** (Leaflet + ArcGIS tiles), logic tính khoảng cách tách đoàn (ngưỡng 2.0 km), deep-link Google Maps và nút báo **SOS**.
- [ ] T06: Triển khai **Nhiệm vụ xe** + luồng **Trao đổi nhiệm vụ / San thùng quà** 2 chiều (chặn gửi trùng và chặn số quà âm).

## Phase 2 — Bộ đàm PTT & Kho ảnh Google Drive
- [ ] T07: Triển khai module **Bộ đàm PTT** 2 kênh (`Tài xế` / `Cả đoàn`) dùng `MediaRecorder` có fallback codec Android (`webm/opus`) và iOS (`mp4/aac`), thêm `Wake Lock API` và giới hạn 20s/lượt.
- [ ] T08: Cài đặt **Floor Control** (khóa mic 1 người/kênh tại 1 thời điểm) và tác vụ dọn file thoại quá 48 giờ.
- [ ] T09: Kết nối thư mục **Google Drive chung** theo từng điểm dừng (Apps Script hoặc Drive API) + hàng đợi upload ảnh offline bằng `IndexedDB`.

## Phase 3 — Hậu cần & Kiểm thử thực địa
- [ ] T10: Hoàn thiện **Điểm danh nhanh đầu xe** (`x/4 người`) và thanh **Thông báo ghim (Broadcast)** từ BTC.
- [ ] T11: Thêm kiểm thử đơn vị (unit test) cho hàm tính khoảng cách GPS (Haversine), logic san quà và state machine của `task_swaps`.
- [ ] T12: Chạy thử thực địa trên 2–3 điện thoại (Android + iPhone) với kịch bản: bật/tắt 4G, đổi nhiệm vụ chéo, gửi PTT liên tiếp, phát SOS và upload ảnh dung lượng lớn.
- [ ] T13: Rà soát lại `converge` (đối chiếu 100% tính năng giữa code thực tế và `spec.md`).
