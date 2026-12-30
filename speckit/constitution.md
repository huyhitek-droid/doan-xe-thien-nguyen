# Constitution — Đoàn Xe Thiện Nguyện PWA (10 xe · ~40 người)

> Bộ nguyên tắc bất biến áp dụng cho toàn bộ quá trình thiết kế, lập trình và kiểm thử. Mọi thay đổi trong `spec.md`, `plan.md` và `tasks.md` đều phải tuân thủ tài liệu này.

## 1. Quy mô & Tối ưu chi phí
- Thiết kế chuẩn cho **10 xe (~4 người/xe, tổng ~40 người)**, tối ưu vận hành hoàn toàn trong hạn mức miễn phí của Firebase (Spark) và Google Drive chung.
- Không bật GPS live đồng thời trên toàn bộ 40 điện thoại; chỉ **1 thiết bị chính / xe** (Trưởng xe hoặc Tài xế) phát tọa độ chu kỳ 15–30 giây/lần.

## 2. Chịu mạng yếu & An toàn khi di chuyển (Offline-First)
- Mọi thao tác cốt lõi (xem danh sách xe, SĐT trưởng xe, lịch trình, checklist nhiệm vụ, tạo tin thoại PTT, chọn ảnh upload) phải hoạt động được khi mất 3G/4G nhờ hàng đợi lưu cục bộ (IndexedDB / Local Queue) và tự đồng bộ khi có mạng.
- Giao diện tối ưu thao tác **1 ngón cái trên điện thoại**, nút khẩn cấp (`SOS`) và nút bộ đàm (`PTT`) phải to, rõ, độ tương phản cao để sử dụng nhanh trên xe.

## 3. Phân quyền & Chống nhiễu
- Áp dụng 2 vai trò gọn nhẹ: **Trưởng đoàn / BTC** (1–3 người) và **Thành viên** (mỗi xe chọn 1 **Trưởng xe/Tài xế**).
- Kênh **Tài xế (10 xe)** giới hạn quyền nói cho Trưởng xe/Tài xế & BTC; thành viên ngồi sau có thể bật nghe. Mọi kênh PTT bắt buộc có **chống nói đè (Floor Control)** và giới hạn tối đa 20–30 giây/lượt.
- Việc **đổi nhiệm vụ / san quà** giữa 2 xe phải có bước **Xác nhận 2 chiều** (xe gửi yêu cầu -> xe nhận bấm xác nhận) và lưu lịch sử không cho xóa ngầm.

## 4. Quyền riêng tư & Dữ liệu
- Không yêu cầu tạo tài khoản email/mật khẩu phức tạp; tham gia bằng **Mã PIN chuyến đi + chọn xe/tên**.
- File âm thanh PTT tự hết hạn và xóa sau 24–48 giờ để tránh phình dung lượng. Ảnh/video gốc lưu trực tiếp vào thư mục **Google Drive chung** của chuyến đi.

## 5. Kỷ luật kỹ thuật
- Không viết code trước khi `spec.md`, `plan.md` và `tasks.md` đã được soát chéo.
- Mọi hàm tính khoảng cách GPS, san tải số thùng quà và chuyển trạng thái nhiệm vụ phải tách rời khỏi UI và có kiểm thử edge case (mất mạng, số quà âm, đổi trùng nhiệm vụ, mic bị từ chối).
