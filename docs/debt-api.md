# 3.10 · Công nợ & đối soát

Các API công khai đi qua Gateway với JWT. Hóa đơn có cùng mã với booking. Giá trị tiền là số nguyên VNĐ.
Import [Postman Collection](Hotel-Management.postman_collection.json) và dùng môi trường thử nghiệm.
Điền token ADMIN cục bộ, chọn từng yêu cầu riêng lẻ. Không chạy cả collection liên tiếp vì thu tiền mặt và tạo QR là hai lựa chọn thay thế nhau.
Chỉ dùng chức năng payOS trong môi trường có provider giả lập. Các test JUnit và Playwright không cần khóa thật.

## Hợp đồng API

| Phương thức và đường dẫn | Ý nghĩa |
|---|---|
| `POST /api/bookings/{id}/check-out-debt` | Mới. ADMIN gửi `{"expected":"700000","reason":"Chờ ngân hàng xác nhận"}` và `Idempotency-Key`. Kết quả 200, đợi Kafka đồng bộ hóa đơn. |
| `GET /api/invoices/reconciliation` | ADMIN nhận `debts`, `cases`, `activities` và `history`. |
| `GET /api/invoices/reconciliation/{id}/{caseId}/payos` | Đối chiếu trạng thái, tiền đã nhận và tham chiếu. Ghi nhớ tín hiệu đã có tiền để khóa thu lại, không ghi có bằng tra cứu. |
| `POST /api/invoices/reconciliation/{id}/orders/{code}/refresh` | Mới. ADMIN kiểm tra lại đơn cuối kỳ đang chờ theo đúng mã. Trả số dư và đơn chờ hiện tại. Gửi lại mã đã mở khóa không tác động đến đơn mới. |
| `POST /api/invoices/reconciliation/{id}/{caseId}/resolve` | ADMIN gửi quyết định `REFUND` hoặc `APPLY` với `Idempotency-Key`. |
| `GET /api/invoices/booking/{id}` | Xem `state`, `balance_due`, `netPaid`, `pendingPayment`, `reviewing` và `frozen`. |
| `GET /api/invoices/booking/{id}/payments` | Số dư, lịch sử và QR hiện tại. Thêm `/status` để xác minh đơn chờ. |
| `POST /api/invoices/booking/{id}/payments/cash` | Dùng lại API thu tiền với `{"expected":700000,"tendered":700000}` và `Idempotency-Key`. |
| `POST /api/invoices/booking/{id}/payments/payos` | Dùng lại API tạo QR với `Idempotency-Key`. Chỉ hiển thị QR hợp lệ của đơn hiện tại. |

Khi trả phòng còn nợ, chỉ ADMIN được thu và đối soát. Mỗi khóa yêu cầu gồm 8–80 ký tự chữ, số, gạch ngang hoặc gạch dưới. Dùng lại khóa và nội dung khi gửi lại cùng thao tác. Với yêu cầu khác, tạo khóa mới.
Lý do ghi nợ và ghi chú xử lý dài 1–240 ký tự sau khi bỏ khoảng trắng ngoài. Lỗi 400 là dữ liệu không hợp lệ, 403 là thiếu quyền, 409 là xung đột cần đọc lại, 422 là từ chối tạo link đã xác định, 503 là dịch vụ chưa sẵn sàng hoặc chưa xác minh được kết quả. Không thu thêm khi còn nghi vấn.

## Dữ liệu và phục hồi

Flyway Billing V12 thêm thông tin quyết định vào chính dòng `invoices` đã khóa. `debt_amount` lưu số xác nhận ban đầu. Số đang nợ bằng tiền phòng cộng phí dịch vụ trừ cọc đã trả và tiền cuối kỳ đã ghi nhận, cộng hoàn tiền được phân bổ. Không cộng khoản ghi nợ vào `invoice_receipts`. Báo cáo tính giá trị hóa đơn theo ngày trả phòng và thực thu theo ngày ghi nhận. Chỉ khoản hoàn đã phân bổ làm giảm thực thu ròng.

Booking giữ khóa booking và gọi `POST /internal/invoices/{id}/freeze-debt` bằng xác thực nội bộ. Billing kiểm tra khách, tiền phòng, cọc, số dư và quyết định cũ. Sau khi commit, Booking yêu cầu dọn phòng, giải phóng lịch và phát `booking.checked-out` qua outbox. Nếu lỗi giữa chừng, CheckoutRecovery đọc danh sách đã khóa và kiểm tra `GET /internal/invoices/{id}/frozen-debt?total=...` trước khi tiếp tục. Checkout thông thường vẫn kiểm tra số dư bằng không. Không gọi trực tiếp API nội bộ từ trình duyệt.

Khi Kafka cập nhật ngày trả phòng, hóa đơn chuyển sang `BALANCE_DUE` hoặc `SETTLED` nếu tiền đã đến. Hóa đơn giữ khóa chỉnh sửa dịch vụ. Không mở lại booking khi thu nợ. Các mã cũ thiếu thông tin ADMIN, thời điểm hoặc phòng không được gán dữ liệu giả.

Trong hàng đợi, `debts.blocked` khóa việc thu lại. `cases.payable` đánh dấu các khoản cần hoàn. Những trường hợp còn lại cần đối soát. `history` lưu chứng từ hoàn và ghi có, `activities` lưu ghi nợ, thu nợ và mở khóa. Giao diện tìm kiếm và chia trang tại máy khách. Thông tin khách lấy theo nhóm tối đa 50 booking.

## Kiểm thử thủ công trên dữ liệu giả

1. Dùng booking CHECKED_IN tổng 1.000.000 đồng, đã cọc 300.000 đồng. RECEPTIONIST không thấy nút ghi nợ và gọi trực tiếp phải nhận 403. Trả phòng thông thường khi còn thiếu tiền phải thất bại.
2. ADMIN chọn **Trả phòng và ghi nợ**, kiểm tra 700.000 đồng, nhập lý do và xác nhận. Chờ CHECKED_OUT, lịch trống, phòng chờ dọn, hóa đơn BALANCE_DUE. Kiểm tra báo cáo chỉ có 300.000 đồng thực thu.
3. Trong **Phải thu**, thử tìm bằng tên khách và mã đơn. Thu tiền mặt, xác nhận một lần. Kỳ vọng SETTLED, thực thu 1.000.000 đồng, công nợ bằng 0. Đối chiếu lịch sử.
4. Dùng booking khác với QR đang chờ. Trả phòng ghi nợ vẫn thành công. Trong **Chờ đối soát**, kiểm tra đơn có mã khác hoặc sai tiền vẫn khóa. Chỉ khi payOS xác nhận đơn đã đóng, không có tiền và không có giao dịch, mới được tạo QR khác. Đơn chưa từng nhận link, đã hết hạn và được API xác nhận không tồn tại có thể được giải phóng. Nếu mã xung đột, không hủy đơn của bên khác.
5. Giả lập webhook hợp lệ sau checkout và gửi lặp. Chỉ một khoản thu được ghi nhận. Nếu đã thu bằng tiền mặt, kiểm tra khoản chuyển thêm tại **Phải trả**. Không tự ghi có lần hai. Khi tiền lệch số, đối soát toàn bộ khoản chuyển trước khi hoàn, không tự tách phần chênh.
6. Hủy một booking đã nhận cọc. Trong **Phải trả**, chọn phương thức, nhập mã chứng từ riêng và ghi chú rồi xác nhận đã hoàn trong kịch bản giả lập. Kiểm tra **Lịch sử xử lý** và thực thu ròng. Ứng dụng không gửi lệnh chuyển tiền.
7. Chạy lại các kiểm thử phục hồi bằng Gradle và Playwright trên bundle đã build. Đặt `PLAYWRIGHT_DIST=1` khi chạy Playwright để dùng API giả lập và không khởi động dev server.
