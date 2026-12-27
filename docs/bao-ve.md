# Tập bảo vệ bằng một yêu cầu thật

**Đề bài thử** — Khách muốn tìm các phòng có giá mỗi đêm tối đa 400.000đ. Nếu không truyền giá thì API cũ vẫn phải chạy. Giá bằng mức tối đa được chấp nhận. Giá âm trả HTTP 400.

## 1. Đọc code theo đường đi của request

Trong IntelliJ nhấn Ctrl+N, nhập tên class rồi Ctrl+B trên tên hàm để xem khai báo. Ctrl+Alt+B mở implementation của interface. Đặt breakpoint ở dòng đầu hàm list trong RoomServiceImpl, chạy Debug riêng HotelApplication.

| Thứ tự | Mở class | Trả lời khi thầy hỏi |
|---|---|---|
| 1 | Routing | Gateway chuyển /api/rooms tới hotel-service qua Eureka. |
| 2 | RoomController | Spring gắn query vào RoomFilterRequest và kiểm tra dữ liệu. |
| 3 | RoomService | list nhận JWT tùy chọn và bộ lọc, trả PageResponse. |
| 4 | RoomServiceImpl | Kiểm tra quyền và dùng RoomPages kiểm tra khoảng giá, tạo Pageable. |
| 5 | RoomSpecification | Ghép các điều kiện trước khi truy vấn database. |
| 6 | RoomRepository | JpaSpecificationExecutor lọc và phân trang, EntityGraph tải kèm loại phòng. |
| 7 | Room | id là mã tự tăng, roomNumber là số phòng duy nhất. |
| 8 | RoomMapper | MapStruct lấy tên, giá, sức chứa và tiện ích từ RoomType. |
| 9 | RoomApiTest | Kiểm tra cả hai biên giá, phân quyền và phân trang với H2. |

Danh mục phòng hoạt động chưa đảm bảo phòng trống vào ngày cụ thể. Muốn tìm phòng theo ngày, xem AvailabilityServiceImpl.search.

## 2. Thử bằng Postman

Gọi GET công khai với từng URL trong bảng và xem data.content. Dữ liệu minh họa là hai phòng gốc chưa chỉnh sửa.

| URL | Kết quả mong đợi |
|---|---|
| http://localhost:8080/api/rooms | 101 và 102 |
| http://localhost:8080/api/rooms?maxPrice=400000 | 102 |
| http://localhost:8080/api/rooms?maxPrice=300000 | 102 |
| http://localhost:8080/api/rooms?maxPrice=299999 | Danh sách rỗng |
| http://localhost:8080/api/rooms?maxPrice=-1 | HTTP 400 |

## 3. Kiểm chứng bộ lọc

Chạy `.\gradlew.bat :hotel-service:test --tests "*RoomApiTest"`. RoomSpecification nối roomType và gọi RoomTypeSpecification.addConditions. Tìm điều kiện cb.le trên pricePerNight trong hàm này. Bài filterBeforePaginationAndIncludeBoundaries kiểm tra cả biên bằng nhau và trường hợp không có kết quả. Điều kiện sức chứa tối thiểu dùng cb.ge. Xem [API phòng và nâng cấp dữ liệu](rooms.md).

| Nếu thầy yêu cầu | Điểm bắt đầu |
|---|---|
| Thay điều kiện check-in | BookingServiceImpl.checkIn và BookingServiceImplTest |
| Thay cách tính tiền đêm | shared/Stay.total và StayTest |
| Thêm trường cho phòng | Thêm migration mới sau V4 trong hotel-service, rồi Room, RoomCreateRequest, RoomUpdateRequest, RoomResponse, RoomMapper và test |
| Thêm dữ liệu trả về sau đăng nhập | AuthServiceImpl.issue và TokenResponse. Không trả hash mật khẩu. |
| Đổi thời gian giữ phòng | AvailabilityServiceImpl.hold và BookingServiceImpl.expire phải thống nhất |
| Sửa luồng thanh toán lỗi | BillingServiceImpl.handle → BookingConsumer → BookingServiceImpl.payment |
| Sửa sự kiện thông báo | NotificationConsumer và NotificationServiceImpl.recordNotice |

Không chỉnh migration đã chạy trên database cũ. Flyway kiểm tra checksum. Với thay đổi xóa cột, cần thiết kế giai đoạn tương thích để còn rollback.
