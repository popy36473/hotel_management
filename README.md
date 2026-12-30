# Hotel Management · Java 21 · Spring Boot · Gradle Multi-Module

**Vận hành Docker** · [Prometheus và Grafana](monitoring/README.md) · [Fluent Bit, Elasticsearch và Kibana](logging/README.md). Các bộ cấu hình này triển khai riêng, không tự khởi động cùng ứng dụng.

**Trước khi nâng cấp database có dữ liệu**, xem [hướng dẫn chuyển mã phòng và kiểm tra dữ liệu](docs/rooms.md).

**Thanh toán cọc** dùng [payOS qua Billing Service](docs/payos.md). Cấu hình kênh thanh toán và webhook HTTPS trước khi cho khách sử dụng. Giao dịch trên kênh thật có thể chuyển tiền thật.

**Bắt đầu học ở [bài tập bảo vệ](docs/bao-ve.md)**. Mở RoomController bằng Ctrl+N trong IntelliJ. Chọn phương thức list, xem RoomService rồi dùng Ctrl+Alt+B để đến RoomServiceImpl. Đây là đường đi ngắn nhất từ request tới dòng code lọc phòng.

## Mở bản mới mà vẫn giữ database đang có

1. Dừng các ứng dụng Java cũ trong IntelliJ. Giữ Docker Desktop cùng PostgreSQL, Kafka đang chạy. Giải nén vào một thư mục mới. Tránh chép đè source cũ vì các controller cũ sẽ còn lại và trùng route. Không xóa volume Docker.
2. Mở thư mục chứa settings.gradle bằng IntelliJ. Chọn JDK 21 và Gradle JVM 21, dùng Wrapper và chờ Gradle đồng bộ. Nếu IntelliJ gạch đỏ code do Lombok hoặc MapStruct, build bằng Gradle, reload project và kiểm tra annotation processing.
3. Nếu ba container đã chạy từ bản Compose một file, sao chép riêng thư mục config/hotel-dev từ project cũ sang cùng vị trí trong project mới. Thư mục này chứa mật khẩu, không tải lên GitHub. Nếu bắt đầu mới, chạy `docker compose up -d --wait` ở gốc để tạo thư mục này. Compose giữ tên project hotel-dev và volume cũ. Không chạy thêm bản Compose thứ hai trên cùng cổng.
4. Dùng Terminal PowerShell tại gốc. Chạy `.\gradlew.bat clean build`. Có thể chạy riêng `.\gradlew.bat :hotel-service:test --tests "*RoomServiceImplTest"` trước mà không cần khởi động service.
5. Đặt Working directory của các cấu hình Run là thư mục chứa settings.gradle (`$PROJECT_DIR$`). Khi chạy IntelliJ từ thư mục classes, để trống Active profiles. Chỉ cấu hình [BillingApplication](.run/BillingApplication.run.xml) nạp `$PROJECT_DIR$/.env`. Không đưa khóa vào XML hay cấu hình dùng chung cho tất cả service.

Identity tạo `admin@gmail.com` với role ADMIN khi chưa có ADMIN, kể cả khi đã có CUSTOMER. Mật khẩu local mặc định là `12345678` nếu không đặt `HOTEL_ADMIN_PASSWORD`. Đổi mật khẩu bằng `PUT /api/auth/change-password` với Bearer token và hai trường `oldPassword`, `newPassword`. Khởi động lại không đặt lại mật khẩu. Nếu email đã thuộc tài khoản khác, Identity cảnh báo và giữ nguyên tài khoản đó.

Khi triển khai production, bật profile `prod` và cấp `HOTEL_ADMIN_PASSWORD` qua môi trường chạy. Khi cần tạo ADMIN ngoài local, Identity dừng khởi động nếu thiếu mật khẩu, mật khẩu ngoài khoảng 8–64 ký tự hoặc trùng mật khẩu mặc định. JAR không chỉ định profile cũng áp dụng quy tắc này. Biến môi trường chỉ phục vụ khởi tạo lần đầu.
6. Chạy 9 ứng dụng bằng IntelliJ. Chạy EurekaApplication trước, chờ cổng 8761 sẵn sàng, sau đó chạy IdentityApplication, HotelApplication, GuestApplication, AvailabilityApplication, BookingApplication, BillingApplication và NotificationApplication. Cuối cùng chạy GatewayApplication. Docker local chỉ chạy PostgreSQL và Kafka. Nếu thấy H2, kiểm tra lại bước 3 và working directory.
7. Mở http://localhost:8761 xem 8 client. Test qua http://localhost:8080 bằng Postman hoặc demo.http. Khi đổi code một service, chỉ cần chạy lại service đó nếu không đổi hợp đồng liên service.
8. Trong thư mục `frontend`, chạy `npm run dev` nếu Vite chưa chạy. Mở http://localhost:5173.

## Mở đúng file khi sửa chức năng

| Package | Dùng để làm gì |
|---|---|
| controller | Đọc URL, token, tham số, gọi service |
| dto/request và dto/response | Định nghĩa dữ liệu nhận và trả. Các request dùng chung như Stay nằm trong shared |
| service | Hợp đồng các phương thức |
| service/impl | Kiểm tra quy tắc, tính tiền, chuyển trạng thái, quản lý transaction |
| repository | Truy vấn qua JpaRepository và JPQL |
| entity | Ánh xạ bảng qua Hibernate, Lombok sinh getter và setter |
| mapper | MapStruct chuyển entity sang DTO ở nơi cần ánh xạ |
| client | Gọi REST sang service khác bằng OpenFeign |
| event/consumer | Đọc sự kiện Kafka rồi chuyển cho service xử lý |
| scheduler | Chạy định kỳ việc hết hạn giữ phòng và nhắc lịch |
| shared/event/producer | Chuyển sự kiện từ outbox lên Kafka |

Các module chỉ có package cần dùng. Eureka và Gateway không lưu dữ liệu. Trong shared, Events và OutboxProducer dùng JdbcTemplate cho inbox/outbox. Bảy service dùng JPA cho bảng nghiệp vụ. Không chia sẻ Entity hoặc Repository giữa các service.

## Kiểm thử và CI

Giai đoạn [3.12 · Kiểm tra vận hành phòng và phục hồi trả phòng](docs/phase-3.12.md) có bài kiểm thử tích hợp bốn dịch vụ. Chạy riêng bằng `./gradlew :booking-service:integrationTest` hoặc chạy cùng các kiểm thử khác bằng `./gradlew build`.

Chạy `.\gradlew.bat test` cho cả project. Báo cáo từng module nằm ở build/reports/tests/test/index.html của module đó. Xem [minh chứng local](docs/verification.txt). Workflow .github/workflows/ci.yml build và chạy test khi có Pull Request hoặc push main. Chưa cấu hình CD, GHCR, Trivy và triển khai server.

Hai script Python tùy chọn phục vụ kiểm thử tích hợp trong môi trường riêng. Không dùng dev.py cùng lúc với Docker, IntelliJ hoặc dữ liệu thật. Khi cấu hình PostgreSQL có hiệu lực, smoke.py sẽ ghi dữ liệu vào database đang kết nối. Không cần Python cho các bước IntelliJ, Postman và JUnit ở trên.

## Phân chia trách nhiệm

| Module | Cổng | Dữ liệu và nghiệp vụ |
|---|---:|---|
| eureka-service | 8761 | Danh bạ dịch vụ |
| api-gateway | 8080 | Routing theo tên Eureka và kiểm tra JWT |
| identity-service | 8081 | accounts, sessions, cấp JWT RS256, refresh token dùng một lần |
| hotel-service | 8082 | Phòng của một khách sạn, giá theo đêm, loại phòng và tiện ích dạng thuộc tính |
| guest-service | 8083 | Hồ sơ khách theo ID tài khoản |
| availability-service | 8084 | holds và nights, mỗi đêm chỉ thuộc một đơn |
| booking-service | 8085 | Điều phối đặt, sửa ngày, hủy, check-in và check-out |
| billing-service | 8086 | invoices, charges, booking_deposits, liên kết thanh toán và webhook payOS |
| notification-service | 8087 | Lịch sử thông báo và nhắc trước ngày nhận phòng |
| shared | — | Guard, Errors, Stay, Event và Events |

## Quy tắc nghiệp vụ

1. POST /api/auth/register tạo CUSTOMER. Guest nhận user.registered qua Kafka. Sau đăng nhập, bổ sung hồ sơ bằng PUT /api/guests/me. Nếu hồ sơ chưa tới, đợi một chút rồi thử lại.
2. POST /api/bookings yêu cầu Idempotency-Key riêng cho mỗi lần đặt. Khi thử lại cùng yêu cầu, dùng lại khóa. Mỗi đơn một phòng, 1–365 đêm, tính từ ngày đến đến trước ngày đi. Phòng bị giữ 15 phút. Đơn đang xử lý trả HTTP 202. Hai yêu cầu khác khóa tranh một phòng sẽ có một bên nhận 409.
3. Billing nhận `booking.created`, tính cọc và chờ thanh toán. Chỉ webhook payOS hợp lệ mới có thể phát `payment.succeeded`. Booking kiểm tra thời hạn và chốt phòng với Availability. Kiểm tra kết quả qua `GET /api/bookings/{id}` và `GET /api/payments/bookings/{id}`. Tiền cọc cần hoàn được đánh dấu để nhân viên xử lý.
4. PUT /api/bookings/{id} nhận trực tiếp roomId, arrival, departure. Chỉ sửa ngày của phòng đã xác nhận. Giá gốc được lưu lại, tiền tính theo số đêm bằng số nguyên VND. Hủy trước check-in qua POST /api/bookings/{id}/cancel.
5. ADMIN tạo lễ tân qua POST /api/users/receptionists với email và password. Nhân viên check-in đúng ngày đến qua POST /api/bookings/{id}/check-in. Thêm khoản phí qua POST /api/invoices/booking/{id}/items với label và amount. POST /api/bookings/{id}/check-out giải phóng phòng và gửi sự kiện quyết toán theo số đêm đã đặt.
6. Xem GET /api/invoices/booking/{id} và GET /api/notifications. Xử lý bất đồng bộ có thể chậm vài giây. Thông báo được lưu trong database. Không gửi email, SMS thực.

## Phạm vi bản DEV

Các migration Flyway cũ được giữ nguyên. Hibernate kiểm tra cấu trúc bảng lúc khởi động. H2 chỉ là cấu hình dự phòng khi thiếu file kết nối. Các giá trị tiền dùng số nguyên VND, mỗi đơn một phòng. Check-out tính theo số đêm đã đặt, chưa hỗ trợ đổi phòng hoặc quyết toán lưu trú sớm. GET /api/rooms công khai trả data.content. Dùng id kiểu số của từng phòng làm roomId khi đặt. Khóa JWT sinh mới khi khởi động Identity. Logout thu hồi refresh token, access token tồn tại tối đa 15 phút.

Giao dịch giữa hai service qua REST không cùng một transaction. Chưa có cơ chế tự động đối soát mọi trường hợp mất kết nối khi chốt, sửa hoặc hủy phòng. Môi trường này dành cho phát triển local.
