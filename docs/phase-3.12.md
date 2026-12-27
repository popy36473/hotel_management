# 3.12 · Kiểm tra vận hành phòng và phục hồi trả phòng

## Khi cập nhật local

- Dùng IntelliJ cho cả chín ứng dụng. Chỉ chạy PostgreSQL, Kafka và Kafka UI trong Docker. Dùng cấu hình `.run/BillingApplication.run.xml` cho Billing. Frontend chạy bằng `npm run dev` trong `frontend`.
- Cập nhật đồng bộ Billing, Booking, Hotel và Availability khi không có người đang nhận hoặc trả phòng. Hotel yêu cầu mã đơn khi tiếp nhận yêu cầu dọn nội bộ. Booking dùng API nội bộ mới của Billing. Flyway áp dụng V6 trên Hotel và V11 trên Billing khi khởi động.
- Trước khi dùng với dữ liệu cũ, đối chiếu các hóa đơn đã khóa nhưng chưa tất toán. Booking sẽ tự tiếp tục các lượt trả phòng hợp lệ khi các dịch vụ sẵn sàng. Hóa đơn đã thu đủ nhưng chưa có yêu cầu trả phòng không được tự khóa.

## Quy tắc vận hành

| Tình huống | Kết quả mong đợi |
|---|---|
| Khách cũ chưa trả phòng, kể cả quá ngày dự kiến | Sơ đồ ưu tiên người đang lưu trú. Chặn nhận khách tiếp theo và đổi trạng thái thủ công. |
| Phòng có đơn xác nhận, đang chờ dọn | Cho phép hoàn tất dọn. Chỉ nhận khách khi phòng ACTIVE và đúng ngày đến theo giờ Việt Nam. |
| Hai nhân viên cùng thay đổi phòng | Kiểm tra phiên bản bằng `expectedUpdatedAt`. Khi nhận 409, kiểm tra lại sơ đồ trước khi thao tác tiếp. |
| Hóa đơn còn thiếu, chờ thanh toán hoặc đang đối soát | Không chuyển phòng sang chờ dọn, không giải phóng đêm phòng. |
| Trả phòng hoàn tất | Buồng phòng hiển thị phòng chờ dọn. Lễ tân chọn **Đã dọn xong** để mở lại. |
| Hủy đặt phòng sau khi đã cọc | Khách thấy hướng dẫn hoàn thủ công. Admin đối soát và chỉ ghi nhận sau khi đã trả tiền bên ngoài ứng dụng. |

Sơ đồ tải các phòng và `GET /api/bookings/desk-stays` mỗi 30 giây. API giới hạn cho ADMIN và RECEPTIONIST, chỉ trả mã đơn, mã phòng, trạng thái, ngày đến và ngày đi của khách đang ở hoặc đang trong kỳ đặt đã xác nhận.

Khi đổi trạng thái thủ công, Hotel giữ khóa dòng phòng và gửi yêu cầu kiểm tra qua `room.usage.query` với tiền tố `occupancy:`. Booking kiểm tra các đơn CONFIRMED và CHECKED_IN bằng `FOR UPDATE NOWAIT`. Chỉ khi nhận phản hồi FREE đúng mã trên `room.usage.bookings` mới được đổi. Nếu không xác minh được, kiểm tra Kafka và Booking. Quy trình xóa phòng vẫn yêu cầu cả Booking và Availability phản hồi.

## Nếu bị gián đoạn khi trả phòng

1. Billing kiểm tra số dư rồi lưu `frozen=true`. Khi hóa đơn đã khóa, không thu thêm hoặc chỉnh phí. Nếu Billing chưa nhận được yêu cầu và hóa đơn chưa khóa, tải lại hóa đơn để kiểm tra trước khi thử lại.
2. Hotel ghi nhận mã đơn trong `checkout_cleaning` cùng giao dịch với việc chuyển ACTIVE sang CLEANING. Gửi lại cùng mã đơn sau khi đã dọn xong không làm phòng bị khóa lại.
3. Availability giải phóng các đêm theo mã đơn. Nếu lượt giữ đã được giải phóng, gọi lại vẫn an toàn. Booking ghi CHECKED_OUT và sự kiện vào outbox trong cùng giao dịch.
4. Booking quét các hóa đơn DEPOSIT_PAID đã khóa, chưa có ngày trả phòng, theo từng lô tối đa 20 mã. Tác vụ chờ 30 giây giữa các lô và quay về đầu sau khi quét hết. Mỗi lượt phục hồi kiểm tra lại hóa đơn và dùng khóa trên đơn để tránh xử lý trùng với lễ tân.
5. Billing nhận `booking.checked-out` rồi tất toán. Nếu Booking đã CHECKED_OUT nhưng Billing chưa cập nhật, kiểm tra outbox và consumer của Billing. Tác vụ không phát lại sự kiện cho đơn đã kết thúc.

Nếu trạng thái kéo dài, kiểm tra mã đơn trong cảnh báo `Checkout ... still pending`, tình trạng kết nối giữa các dịch vụ, số dư, đối soát và Kafka. Không mở khóa thủ công bằng SQL. Không có cam kết thời gian hoàn tất khi dịch vụ chưa phục hồi.

## Kiểm thử cô lập

Tại gốc dự án, dùng JDK 21.

```powershell
.\gradlew.bat build
.\gradlew.bat :booking-service:integrationTest
Set-Location frontend
npm.cmd run build
npm.cmd run lint
npm.cmd test
npx.cmd playwright test auth.spec.ts invoices.spec.ts customerInvoices.spec.ts
```

`build` đã bao gồm `integrationTest`. Lệnh riêng dùng khi cần kiểm tra lại luồng trả phòng. [CheckoutFlowTest](../booking-service/src/integrationTest/java/vn/hotel/flow/CheckoutFlowTest.java) chạy Flyway, Spring và JPA trên bốn cơ sở H2 riêng, mô phỏng kết nối HTTP và truyền sự kiện Kafka trong bộ nhớ. Ca kiểm thử làm mất phản hồi sau khi Availability đã giải phóng đêm, sau đó kiểm tra phục hồi, sự kiện giao lặp và hoàn tất dọn phòng. Báo cáo nằm tại `booking-service/build/reports/tests/integrationTest/index.html`.

Trước khi triển khai staging, cần xác nhận lại trên PostgreSQL và Kafka thật với dữ liệu thử riêng. Kiểm tra phân quyền, yêu cầu đồng thời, gián đoạn kết nối, khởi động lại và độ trễ tiêu thụ sự kiện. Các bài kiểm thử cô lập không gửi tiền hoặc gọi payOS thật.
