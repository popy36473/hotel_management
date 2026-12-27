# Tiền cọc đặt phòng qua payOS

Billing dùng [SDK Java chính thức](https://github.com/payOSHQ/payos-lib-java) `vn.payos:payos-java:2.0.1` trên Java 21. Cần tải dependency từ Maven Central khi build lần đầu. Xem thêm [API payOS](https://payos.vn/docs/api/) và [quy trình checkout](https://payos.vn/docs/checkout/quick-start-payos-hosted-page/).

## Cấu hình

Chỉ cấp các biến sau cho tiến trình Billing. Mẫu ở [tệp .env.example](../.env.example). Giữ nguyên tệp `.env` đang có. Nếu tạo mới, sao chép tệp mẫu rồi điền các giá trị riêng trong trình soạn thảo. Không đưa khóa vào Vite, dòng lệnh, ảnh chụp hoặc tệp cấu hình dùng chung.

| Biến | Mục đích |
| --- | --- |
| `PAYOS_CLIENT_ID` | Client ID của kênh |
| `PAYOS_API_KEY` | API key của cùng kênh |
| `PAYOS_CHECKSUM_KEY` | Checksum key để ký và xác minh |
| `PAYOS_FRONTEND_URL` | Origin trả về sau checkout. Mặc định `http://localhost:5173`. Dùng HTTPS cho tên miền công khai, không thêm đường dẫn, query hoặc fragment. |
| `DEPOSIT_PERCENT` | Số nguyên từ 1 đến 100, mặc định 30. Tính trên tổng tiền phòng lúc tạo, làm tròn lên đến đồng. |

Khi thiếu một trong ba khóa, Billing vẫn nhận sự kiện và ghi khoản cọc. Tạo link và xử lý webhook trả 503. Không có chế độ tự thanh toán thành công. `.gitignore` loại `.env`, `.env.*` và cho phép `.env.example`. Nếu từng theo dõi tệp chứa khóa trong Git, cần kiểm tra lịch sử và thay khóa đã lộ. Không chạy `docker compose config` in cấu hình đã nội suy trong log.

## Chạy local

1. Sao lưu dữ liệu trước khi nâng cấp. Flyway V5 của Billing tạo bảng `booking_deposits` trên H2 hoặc PostgreSQL. V6 bổ sung cột `deposit_percent` để lưu tỷ lệ lúc tạo đơn. Đơn cũ giữ nguyên số tiền, có thể thiếu tỷ lệ. Cập nhật Booking, Billing, Gateway và các service dùng shared cùng phiên bản. Tránh nâng cấp giữa lúc có đơn đang chờ thanh toán theo luồng cũ.
2. Khởi động PostgreSQL và Kafka theo [README](../README.md). Chạy Eureka, Identity, Hotel, Guest, Availability, Booking, Notification và Gateway như hiện tại.
3. Trong IntelliJ chọn [BillingApplication](../.run/BillingApplication.run.xml). Working directory là `$PROJECT_DIR$`, **Environment variables** nạp tệp `$PROJECT_DIR$/.env`. Không sao chép nội dung tệp vào cấu hình Run. Spring Boot không tự nạp tệp `.env` của Compose khi chạy Java trực tiếp.
4. Kiểm tra cổng 8086 trống rồi chạy BillingApplication trong IntelliJ. Mở `http://localhost:8086/actuator/health` và kiểm tra Eureka có một `BILLING-SERVICE` ở trạng thái UP. Không chạy thêm JAR hoặc Billing Docker.
5. Trong `frontend`, chạy `npm.cmd run dev`. Vite dùng Gateway ở cổng 8080. Origin đăng nhập cần trùng với `PAYOS_FRONTEND_URL` để trình duyệt khôi phục phiên khi quay lại.

## Chạy Billing bằng Docker Compose (chỉ khi chủ động chọn môi trường khác)

Trên Docker Desktop, Billing kết nối PostgreSQL và Kafka qua mạng Compose. Eureka và Identity chạy trên Windows, được gọi qua `host.docker.internal`. Gateway gọi Billing qua cổng `127.0.0.1:8086` được publish cục bộ. Không cần bật host networking. Tránh chạy thêm Billing trong IDE.

Chạy tại thư mục gốc sau khi cấp biến. Dừng BillingApplication trong IntelliJ trước khi chạy. Compose nạp `.env` và chỉ truyền các biến payOS vào Billing. File JAR và thư mục cấu hình database do Compose tạo được gắn chỉ đọc.

```powershell
.\gradlew.bat :billing-service:bootJar
docker compose --profile billing config --quiet
docker compose --profile billing up -d --wait postgres kafka billing
```

Khi khởi động, container sao chép JAR sang thư mục riêng để việc build lại trên host không ảnh hưởng các lớp Java nạp muộn. Sau khi build lại, tạo lại container để dùng bản mới.

Khi PostgreSQL và Kafka đã chạy, dùng `docker compose --profile billing up -d --no-deps --force-recreate billing` sau khi đổi biến hoặc build lại JAR. Không xóa volume.

### Kiểm tra Billing mà Gateway đang gọi

1. Chạy `docker compose --profile billing port billing 8086`. Kết quả cần là `127.0.0.1:8086`. Trên Windows, chạy `Get-Process -Id (Get-NetTCPConnection -LocalPort 8086 -State Listen).OwningProcess` để kiểm tra cổng này do Docker giữ. Nếu Java trong IDE giữ cổng, Gateway có thể gọi nhầm Billing thiếu cấu hình dù container đã nhận đủ khóa.
2. Kiểm tra `http://localhost:8086/actuator/health` và đúng một đăng ký `BILLING-SERVICE` trong Eureka. Billing không dùng cờ `PAYOS_ENABLED`. Cả ba biến xác thực phải có nội dung trong tiến trình đang phục vụ API.
3. Đăng nhập bằng tài khoản chủ đơn và tải lại chi tiết. Trong Network, kiểm tra `GET /api/payments/bookings/{id}` qua Gateway trả `data.paymentConfigured=true`. Cờ này chỉ kiểm tra sự hiện diện của cấu hình. Chỉ tạo link khi muốn thanh toán đơn thật. Không gửi token, URL checkout hoặc nội dung webhook khi báo lỗi.

## Webhook HTTPS công khai

1. Tạo kênh tại [my.payos.vn](https://my.payos.vn/). Lấy ba thông tin xác thực từ cùng kênh, cấp cho Billing rồi khởi động lại service.
2. Dùng reverse proxy hoặc tunnel HTTPS có chứng chỉ hợp lệ. Chỉ chuyển tiếp `POST /api/payments/payos/webhook` đến `http://127.0.0.1:8080/api/payments/payos/webhook`. Giữ nguyên JSON và Content-Type, không yêu cầu đăng nhập, không chuyển hướng. Chặn các đường dẫn khác ở đầu nhận tunnel. Không công khai Eureka, cổng nội bộ hay Kafka.
3. Điền URL dạng `https://payments.example.com/api/payments/payos/webhook` vào cấu hình webhook của kênh. Thay tên miền ví dụ bằng tên miền thực. Lưu để payOS gửi mẫu xác minh. Nếu tunnel đổi tên miền, cập nhật lại URL.
4. Mẫu hợp lệ không có mã đơn tương ứng được trả 200 và không tạo dữ liệu. Chữ ký sai trả 400. Nếu không nhận được 2xx, kiểm tra đường dẫn, kênh, proxy và trạng thái Gateway/Billing. Không ghi chữ ký, nội dung webhook hoặc khóa vào log. Xem [quy tắc chữ ký của payOS](https://payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature/).

## API và trạng thái

| Phương thức và đường dẫn qua Gateway | Quyền và kết quả |
| --- | --- |
| `GET /api/availability/search` | JWT, ngày `arrival`, `departure`, sức chứa `capacity` và bộ lọc `type` nếu có. |
| `GET /api/guests/me`, `PUT /api/guests/me` | Hồ sơ gắn với ID trong JWT. API đọc trả `id`, `full_name`, `phone`. Khi lưu gửi `fullName` và `phone` khác rỗng, tối đa 120 và 32 ký tự. |
| `POST /api/bookings` | JWT, header `Idempotency-Key` và `stay` gồm `roomId`, `arrival`, `departure`. Khi thử lại cùng yêu cầu, giữ nguyên khóa. Đơn mới trả HTTP 202, trạng thái `PENDING`. |
| `GET /api/bookings`, `GET /api/bookings/{id}` | JWT của khách. Danh sách và chi tiết Booking. |
| `GET /api/payments/bookings/{id}` | Chủ đơn hoặc nhân viên. Trả `bookingId`, `orderCode`, `amount` theo VND, `percent` nếu có, `expiresAt` theo giây Unix, `status`, `paymentConfigured` (cho biết Billing đã nhận đủ cấu hình, không xác minh khóa). Không cung cấp URL bằng API đọc. |
| `POST /api/payments/bookings/{id}/link` | JWT của chủ đơn, không cần body. Tạo hoặc lấy lại `checkoutUrl` của đơn chờ còn hạn. Số tiền, mã và URL quay về do Billing quyết định. |
| `POST /api/payments/payos/webhook` | payOS gửi JSON có chữ ký. Không yêu cầu JWT. Đối chiếu mã đơn, số tiền, VND, mã link, mã giao dịch và trạng thái thành công trước khi ghi nhận. |

API có JWT dùng `ApiResponse.data`. Ngay sau khi đặt phòng, Billing có thể tạm trả 404 trong khi chờ Kafka. Giao diện thử lại mỗi 4 giây, tối đa 5 lần gọi kể cả lần đầu. Sau đó chọn **Thử lại**. Nếu GET trả 503, kiểm tra Gateway và đăng ký Billing trong Eureka. Nếu GET trả 200 nhưng `paymentConfigured=false`, kiểm tra biến môi trường của tiến trình Billing. Nếu POST lấy link trả 503 khi đã có cấu hình, kiểm tra kết nối và kênh payOS. Không ghi thông tin xác thực vào log.

Đơn cũ không có khoản cọc mới sẽ không được yêu cầu trả lại.

- Booking giữ phòng 15 phút. `booking.created` mang hạn gốc, kể cả khi Kafka giao chậm. Billing lưu một khoản cọc `WAITING` cho mỗi đơn. Sau khi tạo link, trạng thái là `PENDING`. Tham số cũ `simulateFailure` không điều khiển thanh toán.
- Billing khóa hóa đơn khi cập nhật. Cùng mã giao dịch được gửi lại không phát sự kiện lần hai. Khoản cọc hợp lệ chuyển sang `PAID`, hóa đơn sang `DEPOSIT_PAID`, sự kiện `payment.succeeded` nằm cùng transaction trong outbox. Booking kiểm tra chủ đơn, phiên bản, hạn và phản hồi Availability trước khi xác nhận.
- Tác vụ định kỳ tra cứu link chờ hoặc cần hủy. Hủy, thất bại hoặc hết hạn dẫn đến `CANCELLED`, `FAILED` hoặc `EXPIRED`. Việc hủy link từ Booking được thử lại khi payOS tạm lỗi. Khách quay lại từ checkout không làm thay đổi trạng thái. Nếu thiếu webhook, chỉ tra cứu link thấy PAID cũng không tự xác nhận phòng.
- Tiền đến trễ, đơn đã hủy có cọc hoặc không thể chốt phòng sau khi thu cọc chuyển sang `REVIEW` và `REFUND_PENDING`. Nhân viên đối soát bằng mã đơn, số tiền và tham chiếu tại payOS trước khi xử lý hoàn tiền. Ứng dụng chưa tự hoàn tiền. Khi trả phòng, phần chưa thanh toán được đánh dấu `BALANCE_DUE`.
- Nếu mất phản hồi khi tạo link, kiểm tra mã đơn trên kênh trước khi hỗ trợ khách. Ứng dụng giữ cùng mã đơn và không tạo mã mới để thu tiền lần hai. Sai số tiền hoặc sai mã link cần đối soát thủ công.

## Kiểm thử không chuyển tiền

```powershell
.\gradlew.bat test
Set-Location frontend
npm.cmd run build
npm.cmd run lint
npm.cmd test
$env:PLAYWRIGHT_DIST = '1'
try { npm.cmd run test:e2e -- auth.spec.ts -g 'customer selects|customer keeps|deposit checkout' } finally { Remove-Item Env:PLAYWRIGHT_DIST }
```

JUnit dùng H2 và mock cổng thanh toán. Bài kiểm thử chữ ký SDK chỉ xử lý JSON cục bộ với khóa ngẫu nhiên. Playwright chặn điều hướng đến payOS trong trình duyệt. `smoke.py` chỉ dùng trong môi trường thử nghiệm tách biệt, không tạo link hay chuyển tiền.

## Kiểm tra trên trình duyệt

1. Đăng nhập bằng tài khoản CUSTOMER tại `http://localhost:5173`. Chọn ngày nhận, ngày trả và số khách, tìm phòng trống rồi mở chi tiết phòng. Chỉ tiếp tục khi hệ thống báo phòng còn trống.
2. Chọn **Đặt phòng**. Kiểm tra họ tên và số điện thoại. Nếu vừa tạo tài khoản, có thể cần chờ Guest nhận sự kiện đăng ký rồi bấm **Thử lại**.
3. Chọn **Giữ phòng và xem tiền cọc**. Hồ sơ thay đổi sẽ được lưu trước khi đặt. Khi mất phản hồi, gửi lại trong cùng hộp thoại để dùng lại mã yêu cầu. Nếu đã đóng hộp thoại, kiểm tra **Tài khoản → Đặt phòng & tiền cọc** trước khi tạo đơn khác.
4. Tại `/bookings/{id}`, đối chiếu tổng tiền, tiền cọc và hạn giữ phòng. Ví dụ tổng 600.001 đồng, cấu hình 30% thì Billing trả 180.001 đồng. Nếu Kafka chưa chuyển sự kiện đến Billing, chờ màn hình tự cập nhật. Có thể để một đơn thử hết hạn sau 15 phút rồi kiểm tra phòng được giải phóng.
5. Chỉ trên kênh đã cấu hình webhook, bấm **Tiếp tục thanh toán cọc** để mở checkout. Có thể quay lại mà không chuyển tiền. Khi thử bằng tiền thật, chủ kênh tự kiểm tra đúng người nhận, số tiền và thời hạn trước khi giao dịch. Quay lại đúng trình duyệt và origin đã đăng nhập.
6. Kiểm tra Billing báo `PAID` sau webhook hợp lệ, rồi Booking báo `CONFIRMED` sau khi nhận `payment.succeeded` và chốt giữ phòng. Trình duyệt bỏ tham số redirect và đọc lại hai API khi quay về. Nếu đã chuyển khoản mà trạng thái chưa cập nhật, kiểm tra lịch sử webhook, Kafka và giao dịch trên kênh trước khi thao tác tiếp. Không trả tiền lần hai. Khoản `REVIEW` cần khách sạn đối soát thủ công.
