# Chuyển ID tài khoản và hợp đồng REST

## Phạm vi

Identity cấp Long duy nhất cho tài khoản. JWT chứa sub dạng chuỗi số và claim role. Guest dùng chính ID này làm khóa chính. Booking, Billing, Notification và Event.owner dùng Long. Event.id vẫn là chuỗi khóa thực thể để hỗ trợ cả mã booking và user.registered. Event ID, refresh token và mã phòng, khách sạn, booking không đổi.

API public trả success, message, data, errors và status (tên HttpStatus). Client đọc data.accessToken, data.refreshToken hoặc data.id. API nội bộ vẫn trả DTO gốc. JWKS, Actuator và Eureka giữ giao thức riêng. Gateway lấy lớp ApiResponse từ shared qua dependency không bắc cầu để tránh kéo Spring MVC vào WebFlux. Gateway chỉ quét package của chính nó.

Identity trả id, email và role tại /api/auth/me. Login và refresh trả id, email, roles, accessToken, refreshToken, type. Họ tên và số điện thoại tiếp tục thuộc Guest.

## Triển khai với PostgreSQL đã có dữ liệu

**Không khởi động đồng loạt bản mới trên dữ liệu UUID trước khi đồng bộ ánh xạ.** Với database mới hoàn toàn và Kafka trống có thể chạy Flyway tự động như cũ. Nếu chỉ một số DB trống vẫn phải chuyển đầy đủ ánh xạ cho các consumer có thể đọc event cũ.

1. Thử trước trên bản sao. Sao lưu và kiểm tra khả năng phục hồi đồng bộ 5 DB và trạng thái Kafka. Lên lịch ngừng ghi, chờ outbox và consumer xử lý hết nếu có thể. Tạm ngừng ứng dụng phiên bản cũ trong cửa sổ bảo trì. Không chạy xen kẽ hai phiên bản.
2. Dùng Flyway CLI với cấu hình kết nối riêng được cấp ngoài repository cho từng DB. Chạy từ root, thay SERVICE bằng tên module và bảo đảm đúng DB trước mỗi lệnh. Không đưa mật khẩu vào dòng lệnh. Chỉ chạy migration, chưa bật web hoặc consumer.
3. Với identity_db dùng `flyway -locations=filesystem:identity-service/src/main/resources/db/migration -target=3 migrate`. Kiểm tra số hàng accounts, accounts_legacy, account_id_map bằng nhau và sessions có số hàng bằng sessions_legacy trước khi nhận ghi mới. ID do cột identity sinh. Bảng cũ vẫn chứa dữ liệu nhạy cảm, phải bảo vệ như bảng chính.
4. Với guest_db, booking_db, billing_db và notification_db dùng `flyway -locations=filesystem:SERVICE/src/main/resources/db/migration -target=3.1 migrate` cho từng module. Bước này tạo bảng account_id_map rỗng. Không tự đánh số lại.
5. Tại psql đã kết nối Identity, xuất đúng hai cột vào thư mục bảo mật ngoài repo. Ví dụ dùng cùng thư mục làm việc cho các phiên psql, với tên file mới.

```sql
\copy (select legacy_id, account_id from account_id_map order by legacy_id) to 'account-map.csv' with (format csv, header true)
```

6. Kết nối từng DB đích bằng psql. Chỉ nhập vào bảng trống. Nếu đã có ánh xạ, đối chiếu và dừng khi khác biệt. Không ghi đè. Dùng lệnh sau trong giao dịch, kiểm tra trước khi COMMIT.

```sql
BEGIN;
\copy account_id_map(legacy_id, account_id) from 'account-map.csv' with (format csv, header true)
select count(*), md5(string_agg(legacy_id || '=' || account_id::text, ',' order by legacy_id))
from account_id_map;
```

So sánh cùng truy vấn đếm và tổng kiểm tra ở Identity. Đối chiếu cả các chủ sở hữu trong DB đích bằng truy vấn sau, thay TABLE_NAME và OWNER_COLUMN tương ứng bằng guests.id, bookings.customer, invoices.customer hoặc notices.customer.

```sql
select count(*) as unresolved
from TABLE_NAME t left join account_id_map m on t.OWNER_COLUMN = m.legacy_id
where m.account_id is null;
```

Chỉ COMMIT nếu kết quả khớp và unresolved bằng 0. Nếu sai hãy ROLLBACK và điều tra. Kiểm tra cả UUID trong event tồn đọng có mặt trong bảng ánh xạ. Giữ bảng này để xử lý các event cũ còn lưu trên Kafka và Outbox.

7. Mỗi DB đích chạy `flyway -locations=filesystem:SERVICE/src/main/resources/db/migration -target=4 migrate` và `flyway -locations=filesystem:SERVICE/src/main/resources/db/migration validate`. V4 từ chối chủ sở hữu thiếu ánh xạ trước khi đổi bảng. Đối chiếu guests_legacy với guests và legacy_customer với customer qua account_id_map. Kiểm tra số bản ghi, tổng tiền hóa đơn, khóa duy nhất đặt phòng. Không sửa các migration đã áp dụng. H2 có thể tự commit DDL, cần thử trên bản sao trước.
8. Khi đã xác minh, giữ Eureka nếu đang chạy. Khởi động lại Identity trước, sau đó Hotel, Guest, Availability, Booking, Billing, Notification và Gateway. Khách cần đăng nhập lại hoặc dùng refresh token hợp lệ để lấy JWT mới. Access token UUID cũ bị từ chối. Kiểm tra API trước khi mở ghi. Nếu cần quay lại, dùng bộ bản sao lưu đồng nhất và phiên bản ứng dụng cũ theo kế hoạch khôi phục đã duyệt. Các bảng legacy chỉ là ảnh chụp khi chuyển đổi.

## Kiểm thử

Chạy Gradle Wrapper với JDK 21 và các task build test prepareDev. Trên môi trường dev riêng có đủ cổng trống, chạy python dev.py --smoke. Không trỏ smoke.py vào môi trường có dữ liệu cần giữ vì kịch bản tạo và cập nhật dữ liệu.

Trong Postman dùng base http://localhost:8080/api. Kiểm tra register với email sai, mật khẩu ngắn, email trùng, đăng ký hợp lệ. Tiếp tục login, refresh hai lần với cùng token, auth/me, guests/me, rooms, availability/search, bookings với Idempotency-Key, invoices/booking/{id}, notifications. Dùng tài khoản khác thử đọc đơn và hóa đơn (403). Kiểm thử check-in, thêm phụ phí và check-out bằng nhân viên. Tạo đơn khác để thử hủy.

## File mới

- `api-gateway/src/main/java/vn/hotel/gateway/GatewayErrors.java`
- `billing-service/src/main/resources/db/migration/V3_1__account_id_map.sql`
- `billing-service/src/main/resources/db/migration/V4__numeric_accounts.sql`
- `booking-service/src/main/resources/db/migration/V3_1__account_id_map.sql`
- `booking-service/src/main/resources/db/migration/V4__numeric_accounts.sql`
- `guest-service/src/main/resources/db/migration/V3_1__account_id_map.sql`
- `guest-service/src/main/resources/db/migration/V4__numeric_accounts.sql`
- `identity-service/src/main/java/vn/hotel/identity/dto/request/LoginRequest.java`
- `identity-service/src/main/java/vn/hotel/identity/dto/request/RefreshTokenRequest.java`
- `identity-service/src/main/java/vn/hotel/identity/dto/request/RegisterRequest.java`
- `identity-service/src/main/java/vn/hotel/identity/dto/response/JWTResponse.java`
- `identity-service/src/main/java/vn/hotel/identity/dto/response/UserResponse.java`
- `identity-service/src/main/resources/db/migration/V3__numeric_accounts.sql`
- `identity-service/src/test/java/vn/hotel/identity/AuthApiTest.java`
- `notification-service/src/main/resources/db/migration/V3_1__account_id_map.sql`
- `notification-service/src/main/resources/db/migration/V4__numeric_accounts.sql`
- `shared/src/main/java/vn/hotel/shared/dto/response/ApiResponse.java`
- `shared/src/main/java/vn/hotel/shared/exception/BusinessException.java`
- `shared/src/main/java/vn/hotel/shared/exception/DuplicateResourceException.java`
- `shared/src/main/java/vn/hotel/shared/exception/FeignExceptionHandler.java`
- `shared/src/main/java/vn/hotel/shared/exception/GlobalExceptionHandler.java`
- `shared/src/main/java/vn/hotel/shared/exception/ResourceNotFoundException.java`
- `shared/src/test/java/vn/hotel/shared/AccountMigrationTest.java`
- `shared/src/test/java/vn/hotel/shared/GuardTest.java`
- `docs/account-refactor.md`

## File đã chỉnh sửa

- `api-gateway/build.gradle`
- `api-gateway/src/main/java/vn/hotel/gateway/GatewayApplication.java`
- `api-gateway/src/main/java/vn/hotel/gateway/Routing.java`
- `availability-service/src/main/java/vn/hotel/availability/controller/AvailabilityController.java`
- `billing-service/src/main/java/vn/hotel/billing/controller/BillingController.java`
- `billing-service/src/main/java/vn/hotel/billing/dto/request/ChargeRequest.java`
- `billing-service/src/main/java/vn/hotel/billing/dto/response/InvoiceResponse.java`
- `billing-service/src/main/java/vn/hotel/billing/entity/Invoice.java`
- `billing-service/src/main/java/vn/hotel/billing/service/impl/BillingServiceImpl.java`
- `booking-service/src/main/java/vn/hotel/booking/client/GuestClient.java`
- `booking-service/src/main/java/vn/hotel/booking/controller/BookingController.java`
- `booking-service/src/main/java/vn/hotel/booking/dto/request/BookingRequest.java`
- `booking-service/src/main/java/vn/hotel/booking/dto/response/BookingResponse.java`
- `booking-service/src/main/java/vn/hotel/booking/entity/Booking.java`
- `booking-service/src/main/java/vn/hotel/booking/repository/BookingRepository.java`
- `booking-service/src/main/java/vn/hotel/booking/service/BookingService.java`
- `booking-service/src/main/java/vn/hotel/booking/service/impl/BookingServiceImpl.java`
- `booking-service/src/test/java/vn/hotel/booking/service/BookingServiceImplTest.java`
- `demo.http`
- `guest-service/src/main/java/vn/hotel/guest/controller/GuestController.java`
- `guest-service/src/main/java/vn/hotel/guest/dto/request/ProfileRequest.java`
- `guest-service/src/main/java/vn/hotel/guest/dto/response/GuestResponse.java`
- `guest-service/src/main/java/vn/hotel/guest/entity/Guest.java`
- `guest-service/src/main/java/vn/hotel/guest/repository/GuestRepository.java`
- `guest-service/src/main/java/vn/hotel/guest/service/GuestService.java`
- `guest-service/src/main/java/vn/hotel/guest/service/impl/GuestServiceImpl.java`
- `hotel-service/src/main/java/vn/hotel/hotel/controller/HotelController.java`
- `hotel-service/src/main/java/vn/hotel/hotel/controller/RoomController.java`
- `hotel-service/src/main/java/vn/hotel/hotel/dto/request/HotelRequest.java`
- `hotel-service/src/main/java/vn/hotel/hotel/dto/request/RoomRequest.java`
- `identity-service/src/main/java/vn/hotel/identity/controller/AuthController.java`
- `identity-service/src/main/java/vn/hotel/identity/controller/UserController.java`
- `identity-service/src/main/java/vn/hotel/identity/dto/request/ChangePasswordRequest.java`
- `identity-service/src/main/java/vn/hotel/identity/entity/Account.java`
- `identity-service/src/main/java/vn/hotel/identity/entity/RefreshToken.java`
- `identity-service/src/main/java/vn/hotel/identity/mapper/AccountMapper.java`
- `identity-service/src/main/java/vn/hotel/identity/repository/AccountRepository.java`
- `identity-service/src/main/java/vn/hotel/identity/repository/RefreshTokenRepository.java`
- `identity-service/src/main/java/vn/hotel/identity/security/TokenProvider.java`
- `identity-service/src/main/java/vn/hotel/identity/service/AuthService.java`
- `identity-service/src/main/java/vn/hotel/identity/service/impl/AuthServiceImpl.java`
- `notification-service/src/main/java/vn/hotel/notification/controller/NotificationController.java`
- `notification-service/src/main/java/vn/hotel/notification/dto/response/NoticeResponse.java`
- `notification-service/src/main/java/vn/hotel/notification/entity/Notice.java`
- `notification-service/src/main/java/vn/hotel/notification/repository/NoticeRepository.java`
- `notification-service/src/main/java/vn/hotel/notification/service/NotificationService.java`
- `notification-service/src/main/java/vn/hotel/notification/service/impl/NotificationServiceImpl.java`
- `shared/build.gradle`
- `shared/src/main/java/vn/hotel/shared/Event.java`
- `shared/src/main/java/vn/hotel/shared/Events.java`
- `shared/src/main/java/vn/hotel/shared/Guard.java`
- `shared/src/main/java/vn/hotel/shared/Stay.java`
- `smoke.py`

## File cũ đã thay thế

- `identity-service/src/main/java/vn/hotel/identity/dto/request/Credentials.java`
- `identity-service/src/main/java/vn/hotel/identity/dto/request/RefreshRequest.java`
- `identity-service/src/main/java/vn/hotel/identity/dto/response/AccountResponse.java`
- `identity-service/src/main/java/vn/hotel/identity/dto/response/TokenResponse.java`
- `shared/src/main/java/vn/hotel/shared/Errors.java`
