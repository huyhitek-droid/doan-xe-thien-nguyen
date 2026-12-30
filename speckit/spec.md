# Specification — Ứng dụng Điều Phối Đoàn Xe Thiện Nguyện

## 1. Mục tiêu & Đối tượng sử dụng
Xây dựng ứng dụng web cài đặt nhanh (PWA, mở bằng link/QR) giúp điều phối một đoàn thiện nguyện quy mô **~40 người di chuyển bằng 10 xe cá nhân (4–7 chỗ / bán tải)**.

Giải quyết 5 bài toán chính trên đường:
1. Biết rõ mỗi xe đang ở đâu, ai dẫn đường, ai chốt đoàn, có xe nào bị tách đoàn quá xa không.
2. Nắm rõ nhiệm vụ & số thùng quà của từng xe, trao đổi nhiệm vụ / san hàng nhanh khi có sự cố.
3. Liên lạc bộ đàm rảnh tay (Push-to-Talk) qua 2 kênh gọn gàng mà không bị trôi tin như chat chữ.
4. Gom ảnh/video chất lượng gốc từ cả đoàn vào một kho chung theo từng điểm dừng để mọi người tải về.
5. Kiểm soát điểm danh đầu xe, quỹ chi phát sinh và tình huống SOS khẩn cấp.

## 2. Phân vai người dùng
- **Trưởng đoàn / BTC (1–3 người):** tạo chuyến, phát thông báo ghim toàn đoàn (Broadcast), điều phối tổng thể 10 xe, duyệt/giám sát các yêu cầu đổi nhiệm vụ.
- **Trưởng xe / Tài xế (10 người):** phát GPS xe mình, điểm danh đủ số người trên xe (VD: `4/4`), nói trên kênh **Tài xế**, gửi & xác nhận yêu cầu trao đổi nhiệm vụ / san thùng quà.
- **Thành viên đoàn (~30 người còn lại):** xem bản đồ, nhiệm vụ xe mình, nghe/nói trên kênh **Cả đoàn**, upload ảnh và tải ảnh gốc về máy.

## 3. Yêu cầu chức năng chi tiết

### FR-01: Bản đồ dẫn đường & Cảnh báo tách đoàn
- Hiển thị lộ trình các điểm dừng chính (tập kết, trạm nghỉ, điểm phát quà 1, điểm phát quà 2...).
- Hiển thị vị trí 10 xe theo vai trò (`Dẫn đường`, `Chở quà`, `Hậu cần`, `Y tế`, `Media`, `Chốt đoàn`).
- Tự tính khoảng cách giữa **Xe dẫn đường** và từng xe / **Xe chốt đoàn**. Cảnh báo màu đỏ khi khoảng cách lệch quá ngưỡng (mặc định `2.0 km`).
- Nút 1 chạm mở **Google Maps** dẫn đường tới điểm dừng kế tiếp hoặc tới thẳng tọa độ một xe đang cần hỗ trợ.
- Nút **SOS** gửi ngay tọa độ, tên xe, loại sự cố (hỏng xe, hết xăng, y tế, lạc đường) lên toàn đoàn.

### FR-02: Nhiệm vụ từng xe & Trao đổi / San quà 2 chiều
- Mỗi xe có danh sách nhiệm vụ riêng (checklist có thể tick hoàn thành) và số thùng quà đang chở.
- Tính năng **Trao đổi nhiệm vụ / San quà**: chọn nhiệm vụ hoặc số thùng quà cần chuyển -> chọn xe nhận -> nhập lý do -> gửi yêu cầu.
- Xe nhận (hoặc BTC) bấm `Xác nhận` -> nhiệm vụ/số thùng quà tự động chuyển sang xe nhận và ghi vào nhật ký bàn giao.
- Nếu số thùng quà san đi lớn hơn số quà hiện có của xe nguồn hoặc bằng 0 -> chặn và báo lỗi rõ ràng.

### FR-03: Bộ đàm Push-to-Talk (PTT) bất đồng bộ
- Gồm đúng 2 kênh:
  - **Tài xế (10 xe):** chỉ Trưởng xe/Tài xế & BTC được giữ nút nói; thành viên nghe được.
  - **Cả đoàn (~40 người):** tất cả thành viên đều nghe/nói được.
- Bấm giữ nút để nói (tối đa 20–30 giây/lượt), thả tay tự gửi đoạn thoại nén nhẹ (`Opus/WebM` trên Android, `AAC/MP4` trên iOS).
- Cơ chế **Floor Control**: tại 1 thời điểm trên 1 kênh chỉ 1 người giữ mic.
- Lưu danh sách các đoạn thoại gần nhất để thành viên nghe lại nếu bị ồn hoặc mất sóng tạm thời.
- Hỗ trợ bật **Giữ sáng màn hình (Wake Lock)** cho tài xế/trưởng xe.

### FR-04: Kho dữ liệu & Hình ảnh chung
- Phân loại ảnh/video theo **Điểm dừng** và **Tên xe**.
- Cho phép chụp/tải ảnh lên từ điện thoại; khi mất mạng đưa vào **Hàng đợi chờ tải (Offline Queue)** và tự đẩy khi có sóng.
- Hỗ trợ chọn nhiều ảnh để tải về hàng loạt hoặc mở thẳng thư mục **Google Drive chung** theo từng điểm dừng để tải bản gốc.

### FR-05: Điểm danh đầu xe & Thông tin đoàn
- Danh sách 10 xe gồm: biển số, vai trò, tên trưởng xe, số điện thoại gọi nhanh (`tel:`), danh sách thành viên (~4 người/xe), trạng thái di chuyển (`Sẵn sàng`, `Đang chạy`, `Đã tới điểm`, `Sự cố`).
- Trưởng xe tick nhanh trạng thái `Đủ người` (`4/4`) sau mỗi điểm dừng nghỉ.
- Thanh **Thông báo ghim (Broadcast)** hiển thị ở đầu app cho toàn đoàn.

## 4. Các trường hợp biên (Edge Cases)
- **Mất sóng 3G/4G ở vùng đèo:** không mất dữ liệu checklist, tin thoại chờ gửi và ảnh chờ upload; giao diện hiện badge `Ngoại tuyến · Đang chờ đồng bộ`.
- **Từ chối quyền micro:** chuyển sang chế độ chỉ nghe hoặc gợi ý gửi tin thoại nhanh mô phỏng / nhắc cấp quyền.
- **Xe đang chờ đổi nhiệm vụ:** khóa không cho gửi trùng 2 yêu cầu chuyển cùng 1 nhiệm vụ đang ở trạng thái `Chờ xác nhận`.
