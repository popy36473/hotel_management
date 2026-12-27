# Quản lý phòng của một khách sạn

## Hợp đồng HTTP

Gateway giữ cổng 8080, Hotel giữ cổng 8082. Các thao tác ghi dùng JWT qua Authorization Bearer. Dữ liệu trả về nằm trong `data` của `ApiResponse`.

| Phương thức và đường dẫn | Quyền | Body và kết quả |
|---|---|---|
| POST /api/room-types | ADMIN | JSON loại phòng. Trả 201 hoặc 409 nếu trùng tên |
| GET /api/room-types | Công khai | Không có body. Trả 200, danh sách ở data.content |
| GET /api/room-types/{id} | Công khai | Không có body. Trả 200 hoặc 404 |
| PUT /api/room-types/{id} | ADMIN | JSON loại phòng. Trả 200, 404 hoặc 409 |
| DELETE /api/room-types/{id} | ADMIN | Không có body. Trả 200, 404 hoặc 409 nếu còn phòng sử dụng |
| POST /api/rooms | ADMIN | JSON tạo phòng bên dưới. Trả 201 |
| GET /api/rooms | Công khai | Không có body. Trả 200, danh sách ở data.content |
| GET /api/rooms/{id} | Công khai | Không có body. Trả 200 hoặc 404 nếu không được hiển thị |
| PUT /api/rooms/{id} | ADMIN | JSON cập nhật bên dưới. Trả 200 |
| PATCH /api/rooms/{id}/status | ADMIN, RECEPTIONIST | JSON trạng thái bên dưới. Trả 200 |
| DELETE /api/rooms/{id} | ADMIN | Không có body. Trả 200, 404, 409 hoặc 503 |

### Tạo và cập nhật loại phòng

POST /api/room-types với tên mới. Tên được bỏ khoảng trắng hai đầu và viết hoa, tối đa 100 ký tự. Tên đã xóa vẫn được giữ bởi ràng buộc duy nhất. Giá và sức chứa bắt buộc. Mô tả và tiện ích là hai chuỗi tùy chọn, mỗi chuỗi tối đa 1.000 ký tự.

```json
{"name":"STUDIO","capacity":2,"pricePerNight":450000,"amenities":"WiFi, bếp nhỏ","description":"Phòng có bếp"}
```

PUT /api/room-types/{id} với id của STANDARD lấy từ GET /api/room-types?name=standard. PUT thay thế toàn bộ thông tin có thể sửa. Các trường tùy chọn bị bỏ qua sẽ trở thành null.

```json
{"name":"STANDARD","capacity":2,"pricePerNight":350000,"amenities":"WiFi, điều hòa, tivi, phòng tắm riêng, nước nóng","description":"Phòng tiêu chuẩn"}
```

GET /api/room-types?page=0&size=10&name=sta&capacity=2&minPrice=300000&maxPrice=700000&sort=pricePerNight,asc tìm theo một phần tên, không phân biệt hoa thường. Sắp xếp theo id hoặc pricePerNight. Cả hai danh sách dùng cùng quy tắc phân trang, khoảng giá và sức chứa tối thiểu.

### Tạo và cập nhật phòng

Ví dụ thêm một phòng chưa có trong dữ liệu mẫu

```json
{"roomNumber":"201","floor":2,"roomType":"STANDARD"}
```

Ví dụ PUT với id lấy từ data.id của phản hồi tạo phòng

```json
{"roomNumber":"201","floor":2,"roomType":"DELUXE","description":"Phòng có ban công và giường phụ"}
```

Tên loại phải khớp đầy đủ sau chuẩn hóa. Loại không có hoặc đã xóa trả 404. Gửi pricePerNight, amenities, capacity, roomTypeId hay status trong POST/PUT phòng trả 400. Nếu mô tả riêng trống, RoomMapper trả mô tả loại phòng. RoomResponse chứa id, roomNumber, floor, roomTypeId, roomType (tên), capacity, pricePerNight, amenities, description, status, createdAt và updatedAt.

Ví dụ đổi trạng thái

```json
{"status":"CLEANING"}
```

- ADMIN có thể chuyển giữa ACTIVE, CLEANING, MAINTENANCE và INACTIVE khi phòng không có khách. Lễ tân có thể chuyển ACTIVE ↔ CLEANING, đưa phòng ACTIVE hoặc CLEANING vào MAINTENANCE và đưa phòng bảo trì về CLEANING để kiểm tra trước khi mở lại.
- Giao diện gửi thêm `expectedUpdatedAt` từ lần đọc phòng. Nếu dữ liệu đã đổi, phòng có khách, đang xử lý nhận/trả phòng hoặc trạng thái trùng, API trả 409. Nếu không xác minh được với Booking qua Kafka, API trả 503 và giữ nguyên trạng thái.
- Sơ đồ gọi `GET /api/bookings/desk-stays` bằng tài khoản nhân viên. Xem [quy trình trả phòng và phục hồi](phase-3.12.md).
- Người chưa đăng nhập và CUSTOMER chỉ thấy ACTIVE. ADMIN và RECEPTIONIST thấy mọi phòng chưa xóa. Mọi vai trò đều bị giới hạn bởi điều kiện chưa xóa. Số phòng tiếp tục được giữ sau khi xóa mềm.
- Ghi thiếu xác thực trả 401, thiếu quyền trả 403, dữ liệu sai trả 400. Số phòng trùng trả 409. Giá là số nguyên VNĐ dương, tối đa 16 chữ số để tổng tiền 365 đêm nằm trong kiểu long của Booking và Billing.
- Truy vấn mẫu `GET /api/rooms?page=0&size=10&sort=pricePerNight,asc&roomNumber=10&floor=1&roomType=DELUXE&capacity=2&minPrice=300000&maxPrice=700000&status=ACTIVE`. Số phòng tìm theo chuỗi con. Sức chứa là mức tối thiểu. Cả hai biên giá đều được tính. Mặc định trang 0, 10 phần tử, id giảm dần. Tối đa 100 phần tử mỗi trang.
- Lấy id dạng số từ từng phòng, ví dụ `{"stay":{"roomId":1,"arrival":"2027-04-02","departure":"2027-04-04"}}`. Số phòng 101 có thể mang id khác 1 trên database cũ. BookingResponse vẫn trả tên trường `room_id` với giá trị số.
- Hai đường dẫn nội bộ GET /internal/rooms và GET /internal/rooms/{id} dùng X-Internal, chỉ trả phòng ACTIVE chưa xóa. Availability dùng khóa chính trên phòng và ngày để ngăn giữ trùng. Khi tạo đơn, Booking chốt giá từ Hotel, kiểm tra lại sau khi giữ và giải phóng nếu phòng đã đóng. Không tính lại giá các đơn cũ theo bảng phòng.

## Nâng cấp Hotel từ V3 lên V4

Sao lưu và kiểm tra bản sao trước khi nâng cấp. Không chạy đồng thời bản Hotel dùng V3 và V4. Khi khởi động hotel-service mới, Flyway chạy V4__room_types.sql một lần. Khởi động lại api-gateway để nhận route mới. Các service còn lại giữ nguyên hợp đồng.

| Loại | Số khách tối đa | VNĐ mỗi đêm |
|---|---:|---:|
| STANDARD | 2 | 300.000 |
| SUPERIOR | 2 | 400.000 |
| DELUXE | 2 | 500.000 |
| FAMILY | 4 | 700.000 |
| SUITE | 2 | 1.000.000 |

- room_types chứa id bigint tự tăng, name duy nhất, capacity, price_per_night numeric(16,0), amenities, description, deleted, created_at, updated_at và deleted_at.
- rooms giữ id, legacy_id, room_number, floor, status, description, deleted, created_at, updated_at và deleted_at. Cột mới room_type_id có chỉ mục, bắt buộc và tham chiếu room_types.id. Quan hệ nhiều phòng đến một loại, tải LAZY, không xóa dây chuyền. View room_id_map vẫn dùng được.
- V4 ánh xạ theo tên, kể cả phòng đã xóa. SET NOT NULL kiểm tra ánh xạ trước khi bỏ room_type, capacity, price_per_night, amenities cũ. Đối chiếu số dòng và id trước và sau nâng cấp.
- Khi tạo hoặc sửa phòng, hệ thống khóa đọc dòng loại phòng tới hết giao dịch. Xóa loại phòng khóa ghi cùng dòng và kiểm tra còn phòng chưa xóa hay không. Phòng đang bảo trì hoặc ngừng hoạt động vẫn chặn xóa loại.
- Đổi giá chỉ cập nhật room_types. RoomSpecification lọc qua JOIN, RoomRepository tải loại cùng danh sách bằng EntityGraph. RoomMapper lấy giá từ loại tại thời điểm đọc. Booking lưu rate và total khi tạo đơn. Billing nhận tổng tiền từ sự kiện của đơn. Đổi giá không phát sự kiện tính lại hóa đơn.

```sql
-- Sau V4, kiểm tra cả phòng đã xóa và giá hiện tại.
select r.id, r.room_number, r.deleted, t.name, t.capacity, t.price_per_night
from rooms r left join room_types t on t.id = r.room_type_id order by r.id;
```

## Nâng cấp PostgreSQL cũ hơn V3

Chỉ dùng phần này khi dữ liệu còn mã phòng dạng chuỗi. Nếu Hotel đã ở V3 thì bỏ qua các bước chuyển mã bên dưới.

**Không khởi động đồng loạt phiên bản mới trên dữ liệu cũ.** Chỉ áp dụng trực tiếp Flyway tự động cho môi trường hoàn toàn mới. Với dữ liệu cũ, cần sao lưu đồng bộ, thử khôi phục trên bản sao, ngừng ghi trong cửa sổ bảo trì và chờ xử lý các sự kiện đang chờ. Không chạy hai phiên bản song song. Dùng Flyway CLI với kết nối riêng được cấu hình bên ngoài repo cho từng database. Không đưa mật khẩu vào lệnh.

1. Trước khi đổi schema, đối chiếu toàn bộ id và số phòng với room_id trong bookings, holds, nights bằng các báo cáo chỉ đọc riêng từ mỗi database. Kiểm tra số hàng, ngày giữ, mã đơn và trạng thái đang xử lý. Dừng nếu có nhiều khách sạn, mã thiếu, trùng số sau khi bỏ khoảng trắng, hoặc đêm không khớp lượt giữ. Xác định khách sạn đích và thống nhất cách lưu trữ, đổi số hay ánh xạ với chủ dữ liệu trước khi làm tiếp. Tuyệt đối không tự gộp phòng theo số.

```sql
-- Hotel
select count(*) from hotels;
select id,hotel_id,number,room_type,capacity,price,active from rooms order by id;
select trim(number),count(*) from rooms group by trim(number) having count(*)>1;
-- Booking
select id,room_id,state,arrival,departure,rate,total from bookings order by room_id,id;
-- Availability
select id,room_id,expires,confirmed from holds order by room_id,id;
select booking_id,room_id,stay_date from nights order by room_id,booking_id,stay_date;
```

2. Chạy lần lượt các đích trung gian, tại thư mục gốc. Chỉ thực hiện khi đã hoàn thành migration tài khoản trước đó theo [hướng dẫn tài khoản](account-refactor.md).

```text
flyway -locations=filesystem:hotel-service/src/main/resources/db/migration -target=2.1 migrate
flyway -locations=filesystem:booking-service/src/main/resources/db/migration -target=4.1 migrate
flyway -locations=filesystem:availability-service/src/main/resources/db/migration -target=2.1 migrate
```

3. Kiểm tra từng dòng `select * from room_migration_plan order by legacy_id` tại Hotel. Tầng đề xuất được lấy từ phần đứng trước hai chữ số cuối nếu số phòng có từ 3 đến 6 chữ số và không bắt đầu bằng 0. Loại phòng được chuẩn hóa chữ hoa. Dừng khi thông tin chưa rõ. Chỉ điều chỉnh bảng kế hoạch sau khi đã xác minh tầng và loại thực tế. V3 từ chối dữ liệu thiếu hoặc loại ngoài STANDARD, SUPERIOR, DELUXE, SUITE, FAMILY. Cờ active cũ chuyển thành ACTIVE hoặc INACTIVE.
4. Chạy Flyway của Hotel với target 3. Kiểm tra số hàng rooms, rooms_legacy và room_id_map bằng nhau. Kiểm tra đủ phòng 101, 102 và tiện ích. Xuất ánh xạ do Hotel cấp bằng psql vào file mới trong thư mục bảo mật. Không đánh số lại tại các service khác.

```sql
\copy (select legacy_id,room_id from room_id_map order by legacy_id) to 'room-map.csv' with (format csv,header true)
```

5. Tại từng database Booking và Availability, chỉ nạp vào room_id_map trống. Dùng cùng file và đối chiếu chính xác từng cặp với nguồn, kể cả khi bảng đã có dữ liệu. Nếu sai, ROLLBACK và dừng. Chỉ COMMIT khi đã kiểm tra xong.

```sql
begin;
\copy room_id_map(legacy_id,room_id) from 'room-map.csv' with (format csv,header true)
select legacy_id,room_id from room_id_map order by legacy_id;
-- Chạy riêng cho từng bảng, thay bookings bằng holds và nights ở Availability.
select distinct t.room_id from bookings t left join room_id_map m on m.legacy_id=t.room_id where m.room_id is null;
```

6. Khi không còn tham chiếu thiếu, chạy Flyway của Booking target 5 và Availability target 3. Đối chiếu lại số hàng, khóa, ngày, rate và total với báo cáo ban đầu. Bảng rooms_legacy, hotels_legacy, holds_legacy, nights_legacy và cột bookings.legacy_room_id giữ dữ liệu cũ. Nếu kiểm tra thất bại, giữ ngừng ghi, phục hồi đồng bộ từ bản sao và điều tra trước khi mở lại. Không reset DB hoặc volume.
7. Chạy V4 của Hotel và kiểm tra theo hướng dẫn phía trên. Đảm bảo Kafka, Eureka và Identity sẵn sàng. Khởi động bản mới của Hotel, Availability, Booking và Gateway. Không cần đổi port. Chờ consumer nhận phân vùng trước khi thử xóa.

## Xác minh trước khi xóa

Hotel khóa dòng phòng, gửi mã phòng lên `room.usage.query` với khóa UUID riêng cho mỗi lần kiểm tra. Booking và Availability sử dụng hai consumer group riêng. Booking trả lời trên `room.usage.bookings` cho các trạng thái PENDING, CONFIRMED, CHECKED_IN. Availability trả lời trên `room.usage.holds` cho lượt giữ đã xác nhận hoặc chưa hết hạn. Chỉ hai phản hồi FREE đúng UUID mới cho phép xóa mềm. Nếu thiếu câu trả lời sau 5 giây hoặc Kafka lỗi, trả 503 và giữ nguyên phòng. Nếu có xung đột trả 409. Dùng broker nội bộ tin cậy. Các sự kiện thanh toán, hóa đơn và thông báo cũ vẫn dùng mã đơn và số tiền đã lưu.

Các bài kiểm thử sử dụng H2 ở chế độ PostgreSQL. Kiểm tra thủ công với Kafka thật trên môi trường thử nghiệm bằng cách tạo đơn, thử xóa khi đang giữ, sau khi xác nhận và sau khi nhận phòng. Các lần này phải trả 409. Sau khi trả phòng và không còn lượt giữ nào khác, xóa trả 200. Thử lại trả 404. Kiểm tra lịch sử đơn và hóa đơn vẫn còn.

## Các file của đợt tách RoomType

Tên lớp dưới đây tương ứng với file Java cùng tên. Mã nguồn Hotel nằm dưới `hotel-service/src/main/java/vn/hotel/hotel`. Các bài kiểm thử nằm trong `src/test/java` của từng module.

| Vị trí | Tạo mới | Chỉnh sửa |
|---|---|---|
| entity | RoomType | Room |
| controller | RoomTypeController | RoomController |
| dto/request | RoomTypeCreateRequest, RoomTypeUpdateRequest, RoomTypeFilterRequest, RoomSearchFilter | RoomCreateRequest, RoomUpdateRequest, RoomFilterRequest |
| dto/response | RoomTypeResponse | RoomResponse |
| mapper | RoomTypeMapper | RoomMapper |
| repository | RoomTypeRepository | RoomRepository |
| service | RoomTypeService | — |
| service/impl | RoomTypeServiceImpl, RoomPages | RoomServiceImpl |
| specification | RoomTypeSpecification | RoomSpecification |
| hotel-service/src/main/resources/db/migration | [V4__room_types.sql](../hotel-service/src/main/resources/db/migration/V4__room_types.sql) | — |
| hotel-service, kiểm thử | RoomApiSupport, RoomTypeApiTest, RoomTypeServiceImplTest | RoomApiTest, RoomServiceImplTest |
| shared | — | Guard, RoomMigrationTest |
| api-gateway | — | Routing, RoomRoutingTest |
| booking-service, kiểm thử | — | BookingServiceImplTest |
| docs | — | rooms.md, bao-ve.md |

Đã bỏ `enums/RoomType.java`. RoomStatus, RoomStatusRequest, RoomService, RoomUsageCheck và GlobalExceptionHandler tiếp tục dùng như trước.

## Chạy kiểm thử với JDK 21

```powershell
.\gradlew.bat :hotel-service:clean test build
```

Để giải thích khi bảo vệ, mở [RoomTypeApiTest](../hotel-service/src/test/java/vn/hotel/hotel/RoomTypeApiTest.java) và xem bài `changeTypeAndUseCurrentPriceForEveryRoom`. Phòng 101 ban đầu thuộc DELUXE. Bài kiểm thử chuyển phòng này sang STANDARD, tạo thêm 201 và giữ phòng 102 có sẵn. Khi cập nhật STANDARD từ 300.000 lên 350.000 đồng, cả ba phòng trả giá mới. Bài `confirmedBookingAndCheckoutKeepOriginalAmountAfterTypePriceChange` trong [BookingServiceImplTest](../booking-service/src/test/java/vn/hotel/booking/service/BookingServiceImplTest.java) kiểm tra giá đơn cũ đến lúc trả phòng và giá đơn mới.
