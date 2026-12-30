# Architecture & Technical Plan — Đoàn Xe Thiện Nguyện PWA

## 1. Công nghệ đề xuất (Tối ưu gói miễn phí cho 40 người)
- **Frontend:** Progressive Web App (PWA) mobile-first bằng HTML5 / Tailwind CSS / JavaScript (hoặc React/Vite khi lên production).
  - Offline storage: `Service Worker` (cache shell ứng dụng) + `IndexedDB` (hàng đợi PTT, ảnh, thao tác đổi nhiệm vụ khi mất mạng).
  - Audio PTT: `MediaRecorder API` tự chọn MIME theo thiết bị (`audio/webm;codecs=opus` cho Android/Desktop, `audio/mp4` cho iOS Safari).
  - Keep screen awake: `Wake Lock API`.
- **Backend / Realtime:** **Firebase (Spark Free Tier)**
  - `Firestore`: lưu `trips`, `vehicles`, `tasks`, `task_swaps`, `voice_clips`, `media_items`, `sos_alerts`.
  - Định mức GPS: 10 xe × 2 lần/phút = 20 lượt ghi/phút (~1.200 lượt/giờ), nằm rất gọn trong hạn mức miễn phí.
  - Auth nhẹ: Mã PIN chuyến đi + lưu thông tin xe hiện tại vào `localStorage` (kèm Firebase Anonymous Auth để khóa Security Rules).
- **Kho ảnh & Video gốc:** **Google Drive chung** (chia thư mục theo `Điểm dừng` / `Xe 01..Xe 10`) kết hợp Google Apps Script webhook (hoặc OAuth tối giản) để upload nền và lấy link xem/tải gốc mà không tốn chi phí egress.
- **Bản đồ:** **Leaflet 1.9.4** với tile nền **ArcGIS World_Street_Map** (nhẹ, không cần API key) + deep-link mở ứng dụng **Google Maps** để dẫn đường turn-by-turn.

## 2. Cấu trúc màn hình (5 Bottom Tabs)
1. **Bản đồ:** Bản đồ đội hình 10 xe + lộ trình tuyến đường + thẻ cảnh báo tách đoàn + nút mở Google Maps + nút SOS.
2. **Nhiệm vụ:** Chuyển giữa `Xe của tôi` (checklist + số thùng quà) và `Toàn đoàn` (10 xe + gửi/xác nhận trao đổi nhiệm vụ & san quà).
3. **Bộ đàm:** Chọn kênh (`Tài xế 10 xe` / `Cả đoàn`), nút PTT tròn lớn bấm giữ nói, công tắc `Giữ sáng`, danh sách đoạn thoại gần nhất có nút phát lại.
4. **Kho ảnh:** Lọc theo điểm dừng, nút chụp/upload ảnh, trạng thái hàng đợi offline, chế độ chọn nhiều ảnh tải về & nút mở Google Drive chung.
5. **Đoàn:** Danh sách 10 xe × ~4 người, điểm danh nhanh đầu xe, gọi nhanh trưởng xe, chỉnh thông báo ghim (dành cho BTC).

## 3. Lược đồ dữ liệu (Firestore Collections)
```text
trips/{tripId}
  - name, pinCode, broadcastText, routeStops[]
  - vehicles/{vehicleId}        // name, plate, role, leader, phone, members[], maxPax, checkedInPax, giftBoxes, lat, lng, status, updatedAt
  - tasks/{taskId}              // vehicleId, title, category, done, lockedBySwapId
  - task_swaps/{swapId}         // fromVehicleId, toVehicleId, type(task|gift), taskId, giftCount, reason, status(pending|accepted|rejected), createdAt, resolvedAt
  - voice_clips/{clipId}        // channel(drivers|all), vehicleId, sender, durationSec, audioUrl, createdAt, expiresAt
  - media_items/{itemId}        // stopId, vehicleId, uploader, thumbUrl, driveUrl, syncStatus(synced|queued), createdAt
  - sos_alerts/{alertId}        // vehicleId, type, note, lat, lng, resolved, createdAt
```

## 4. Chiến lược chống nghẽn & kiểm soát lỗi
- Toàn bộ trạng thái chuyến đi gom vào snapshot gọn theo `tripId`, giảm tối đa listener thừa.
- Tin thoại PTT lưu ngắn gọn (TTL 24–48 giờ); mỗi lượt nói cắt tự động ở giây thứ 20–30.
- Deep-link Google Maps dùng chuẩn `https://www.google.com/maps/dir/?api=1&destination={lat},{lng}`.
