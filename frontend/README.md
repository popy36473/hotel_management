# Luxury Hotel

Giao diện khách hàng, xác thực tài khoản và quản trị của dự án Hotel Management. Đây là ứng dụng Vite độc lập trong thư mục `frontend` của dự án Spring Boot.

## Khởi động trên Windows

Dùng Node.js 22.12 trở lên hoặc Node.js 20.19.x và npm. Từ thư mục gốc của dự án, mở PowerShell và chạy

```powershell
Set-Location .\frontend
npm.cmd install
npm.cmd run dev
```

Mở [http://localhost:5173](http://localhost:5173). Vite dùng cố định cổng 5173. Nếu cần lưu ảnh chụp cục bộ cho buổi demo, chạy `npm.cmd run images` trước khi khởi động Vite. Xem [nguồn ảnh và minh họa dự phòng](IMAGES.md).

Khởi động hệ thống Backend theo hướng dẫn của dự án để xem dữ liệu. Trình duyệt gọi `/api` cùng nguồn. Vite Dev Server và Preview chuyển tiếp nguyên đường dẫn tới `http://localhost:8080`. Khi Gateway chạy ở địa chỉ khác, tạo `.env.local` từ [.env.example](.env.example) rồi đặt `API_GATEWAY_URL` và khởi động lại Vite. Biến này chỉ dùng ở máy chủ Vite. Khi phục vụ thư mục `dist` qua máy chủ khác, cấu hình máy chủ đó chuyển tiếp `/api` và trả `index.html` cho các đường dẫn React Router.

## Các màn hình

| Đường dẫn | Nội dung |
| --- | --- |
| [Trang chủ](http://localhost:5173/) | Banner, tìm phòng, giới thiệu, hạng phòng, tiện ích, thư viện và liên hệ |
| [Danh sách phòng](http://localhost:5173/rooms) | Tìm theo số phòng, hạng phòng, sức chứa, khoảng giá, ngày ở, sắp xếp và phân trang |
| `/rooms/:id` | Chi tiết phòng theo ID do API trả về, ảnh minh họa và chi phí dự kiến |
| [Đăng nhập](http://localhost:5173/login), `/register` | Đăng nhập hoặc đăng ký tài khoản khách hàng |
| `/account`, `/account/change-password` | Xem tài khoản và đổi mật khẩu |
| [Đơn đặt phòng của tôi](http://localhost:5173/bookings), `/bookings/:id` | CUSTOMER xem đơn, mở checkout payOS và theo dõi trạng thái cọc do Backend trả về |
| [Tổng quan](http://localhost:5173/admin) | Dashboard dành cho ADMIN |
| [Quản lý tài khoản](http://localhost:5173/admin/users) | Tìm, lọc, xem chi tiết, tạo lễ tân và xóa tài khoản theo quyền |
| [Quản lý khách hàng](http://localhost:5173/admin/guests) | ADMIN tìm theo email, phân trang, xem chi tiết, tạo và xóa mềm tài khoản khách hàng |
| [Quản lý loại phòng](http://localhost:5173/admin/room-types) | ADMIN tìm theo tên, phân trang, xem, thêm, chỉnh sửa và xóa loại phòng |
| [Quản lý phòng](http://localhost:5173/admin/rooms) | ADMIN tìm phòng, lọc theo loại và trạng thái, xem chi tiết, thêm, sửa, đổi trạng thái và xóa phòng |
| `/receptionist` | Trang chào mừng lễ tân |
| `/#search`, `/#about`, `/#room-types`, `/#amenities`, `/#gallery`, `/#contact` | Điều hướng đến từng phần trên trang chủ |

Bấm **Xem chi tiết** ở thẻ hạng phòng để xem thông tin hạng và lọc các phòng tương ứng. Tại trang danh sách, hai nút **Tìm phòng** và **Lọc phòng** dùng chung bộ điều kiện. URL lưu các điều kiện đã gửi, nên có thể tải lại trang và quay về danh sách từ trang chi tiết.

## Tích hợp API

Các API tra cứu phòng bên dưới dùng GET.

| API | Dữ liệu và cách sử dụng |
| --- | --- |
| `/api/room-types` | `ApiResponse<PageResponse<RoomType>>`. Đọc lần lượt các trang theo `pricePerNight,asc` |
| `/api/room-types/{id}` | Thông tin chi tiết của hạng phòng trong hộp thoại |
| `/api/rooms` | `ApiResponse<PageResponse<Room>>`. Gửi `roomNumber`, `roomType`, `minPrice`, `maxPrice`, `capacity`, `page`, `size` và `sort` khi áp dụng. Số trang API bắt đầu từ 0, giao diện từ 1 |
| `/api/rooms/{id}` | Thông tin phòng, giá mỗi đêm, sức chứa, tiện ích và mô tả |
| `/api/availability/search` | Danh sách theo `arrival` và `departure` dạng `YYYY-MM-DD`, `capacity` và `type` tùy chọn. Danh sách này được lọc thêm theo số phòng, giá, sắp xếp và phân trang ở trình duyệt |

Spring Security hiện cho khách ẩn danh xem bốn API phòng và hạng phòng. API kiểm tra phòng trống yêu cầu đăng nhập. Khi nhận 401 hoặc 403, giao diện giải thích giới hạn và cho phép người dùng chủ động bỏ ngày ở để xem danh mục. Trạng thái `ACTIVE` không chứng minh phòng còn trống theo ngày.

Zod kiểm tra cấu trúc dữ liệu trả về. Giá mỗi đêm và tổng tạm tính dùng `bigint` với `Intl.NumberFormat` để giữ chính xác tiền VNĐ. Với mức giá vượt quá độ chính xác của `number`, trình duyệt phải hỗ trợ `JSON.parse` có `context.source`. Nếu không có chữ số gốc, ứng dụng báo dữ liệu không hợp lệ.

## Quản trị tài khoản

Đăng nhập bằng tài khoản ADMIN đã có. Khi mở trực tiếp trang quản trị, người chưa đăng nhập sẽ đến trang đăng nhập. CUSTOMER và RECEPTIONIST nhận trang 403. Bộ định tuyến giữ lại đường dẫn nội bộ hợp lệ cùng bộ lọc sau khi ADMIN đăng nhập.

| API qua Gateway | Cách sử dụng |
| --- | --- |
| `GET /api/users` | Gửi `page`, `size`, `sort`, tùy chọn `email` và `role`. Trang đầu trên giao diện tương ứng với `page=0`. |
| `GET /api/users/{id}` | Đọc ID, email và vai trò cho ngăn chi tiết. DTO hiện chưa có ngày tạo hoặc trạng thái. |
| `POST /api/users/receptionists` | Chỉ gửi `email` và `password`. Máy chủ quy định vai trò và trả ID mới. |
| `DELETE /api/users/{id}` | Xác nhận trước khi xóa CUSTOMER hoặc RECEPTIONIST. Backend kiểm tra quyền, xóa mềm và thu hồi phiên. |
| `GET /api/rooms`, `GET /api/room-types` | Thống kê số phòng, phòng ACTIVE và loại phòng. Danh sách đơn giá dùng dữ liệu loại phòng đã có. |

Dashboard lấy `totalElements` từ trang đầu với `size=1` cho từng bộ đếm. Truy vấn kho phòng của quản trị viên gửi Bearer token để lấy cả các trạng thái khác ACTIVE. Biểu đồ dùng số lượng của từng vai trò và chỉ hiện khi khớp tổng. Danh sách mới nhất lấy tối đa 5 tài khoản theo `id,desc`.

Dữ liệu tài khoản được phân tách theo phiên và xóa khỏi bộ nhớ đệm khi đăng xuất. Việc thêm và xóa làm mới các truy vấn tài khoản liên quan. Khi hết hạn token, Axios chỉ tự gửi lại truy vấn đọc của trang quản trị sau khi làm mới phiên. Với thao tác thêm hoặc xóa, người dùng xác nhận lại. Access token nằm trong bộ nhớ. Refresh token hiện do Backend trả qua JSON và được lưu trong `sessionStorage` để khôi phục phiên khi tải lại trang. JavaScript cùng nguồn có thể đọc vùng lưu trữ này.

### Kiểm tra giao diện quản trị

1. Mở `/admin` bằng ADMIN. Đối chiếu tổng ở các thẻ với `totalElements` trong Network. Thử thu gọn thanh điều hướng và đổi VI/EN.
2. Nhấn thẻ khách hàng, tìm theo email, đổi số dòng, sắp xếp ID và nhấn F5 để kiểm tra URL cùng phiên đăng nhập. Thử mở chi tiết và xóa bộ lọc.
3. Trên dữ liệu thật, mở rồi hủy hộp thoại tạo và xóa. Kiểm thử tự động dùng phản hồi mô phỏng tách biệt để thực hiện cả thao tác ghi.
4. Đăng xuất, thử mở lại các đường dẫn quản trị. Dùng tài khoản CUSTOMER hoặc RECEPTIONIST để kiểm tra trang 403.

## Quản lý loại phòng

ADMIN vào **Loại phòng** trên thanh bên hoặc chọn thẻ **Tổng số loại phòng** ở Dashboard. Danh sách mặc định gọi `GET /api/room-types?page=0&size=10&sort=id,desc`. Từ khóa `name`, số trang, kích thước trang và thứ tự ID được lưu trong URL. Xem chi tiết và mở biểu mẫu sửa đều lấy dữ liệu mới bằng `GET /api/room-types/{id}`.

`POST /api/room-types` và `PUT /api/room-types/{id}` gửi tên, sức chứa, giá mỗi đêm, tiện nghi và mô tả. Tên được bỏ khoảng trắng hai đầu, chuyển thành chữ hoa và giới hạn 100 ký tự. Sức chứa là số nguyên dương trong phạm vi Integer của Java. Giá là số nguyên dương tối đa 16 chữ số VNĐ. Với giá vượt giới hạn số nguyên an toàn của JavaScript, ứng dụng gửi chuỗi chữ số để Backend đọc chính xác thành BigDecimal. Tiện nghi và mô tả có thể bỏ trống, mỗi trường tối đa 1.000 ký tự.

Các yêu cầu ghi dùng JWT. Nếu cần làm mới phiên sau lỗi 401, hãy xác nhận lại thao tác. `DELETE /api/room-types/{id}` yêu cầu xác nhận và trả 409 khi có phòng đang sử dụng loại phòng này. Backend xóa mềm và giữ tên đã dùng. Sau khi thêm, danh sách về trang đầu theo ID giảm dần để hiển thị bản ghi mới. Khi sửa hoặc xóa, danh sách giữ bộ lọc và tự điều chỉnh nếu trang cuối hết dữ liệu.

### Kiểm tra giai đoạn 3.3

1. Đăng nhập bằng ADMIN, tìm theo một phần tên, đổi số dòng và thứ tự ID rồi tải lại. Mở chi tiết để đối chiếu giá và các trường văn bản.
2. Trên môi trường thử nghiệm, thử bỏ trống tên, nhập giá âm, sức chứa thập phân và tên đã có. Thêm một loại phòng mới, sửa giá và kiểm tra lại bảng giá Dashboard.
3. Thử hủy xóa, sau đó xác nhận xóa loại phòng vừa tạo. Trên môi trường thử nghiệm có phòng được gán loại, thử xóa loại đó và kiểm tra thông báo 409. Thử ngắt mạng rồi dùng **Thử lại**.
4. Chuyển VI/EN, thử trên thiết bị di động và kiểm tra quyền truy cập với CUSTOMER và RECEPTIONIST.

Bài Playwright `tests/e2e/roomTypes.spec.ts` gọi Gateway thật và chỉ chạy khi bật riêng. Dùng hệ thống thử nghiệm tách biệt vì bài này tạo, sửa và xóa mềm một loại phòng. Đặt `API_GATEWAY_URL` nếu Gateway không ở cổng 8080, cùng `PLAYWRIGHT_ADMIN_EMAIL` và `PLAYWRIGHT_ADMIN_PASSWORD` trong môi trường chạy. Đảm bảo Vite đang dùng đúng Gateway thử nghiệm trước khi bật ghi.

```powershell
$env:PLAYWRIGHT_ROOM_TYPE_WRITES = '1'
try { npm.cmd run test:e2e -- roomTypes.spec.ts } finally { Remove-Item Env:PLAYWRIGHT_ROOM_TYPE_WRITES }
```

<details>
<summary>Các tệp Frontend của giai đoạn 3.3</summary>

| Thư mục | Tạo mới | Cập nhật |
| --- | --- | --- |
| frontend | | README.md |
| src | | App.tsx |
| src/pages/admin | RoomTypesPage.tsx | DashboardPage.tsx |
| src/components/admin | AdminPagination.tsx | AdminHeader.tsx, AdminSidebar.tsx, users/UserTable.tsx |
| src/components/admin/roomTypes | RoomTypeTable.tsx, RoomTypeForm.tsx, RoomTypeDialog.tsx | |
| src/hooks | admin/useRoomTypes.ts | useAuthSubmit.ts |
| src/services | | auth/session.ts, roomType/roomTypeService.ts |
| src/utils | adminPaging.ts, roomTypeForm.ts | authRoutes.ts, authForm.ts, userSearch.ts |
| src/styles | admin-room-types.css | admin-users.css |
| src/i18n/locales | | vi.json, en.json |
| tests | | admin.test.ts, auth.test.ts |
| tests/e2e | roomTypes.spec.ts | admin.spec.ts, adminApi.ts |

</details>

## Quản lý phòng

Đăng nhập bằng ADMIN và chọn **Phòng** trên thanh bên hoặc mở thẻ **Tổng số phòng** ở Dashboard. Thẻ **Phòng đang hoạt động** mở sẵn bộ lọc `ACTIVE`. Danh sách quản trị và chi tiết dùng JWT để đọc cả phòng không hoạt động. Các truy vấn công khai vẫn chỉ lấy phòng `ACTIVE`.

| API qua Gateway | Cách sử dụng |
| --- | --- |
| `GET /api/rooms` | Mặc định `page=0&size=10&sort=id,desc`. Tìm theo một phần `roomNumber`, lọc theo tên `roomType` và `status`. URL giữ các bộ lọc khi tải lại. |
| `GET /api/rooms/{id}` | Lấy dữ liệu mới khi xem chi tiết hoặc mở biểu mẫu sửa. |
| `GET /api/room-types` | Đọc tất cả các trang để chọn loại phòng, tra giá và sức chứa. |
| `POST /api/rooms` và `PUT /api/rooms/{id}` | Chỉ gửi `roomNumber`, `floor`, `roomType` và `description`. Phòng mới mặc định có trạng thái `ACTIVE`. |
| `PATCH /api/rooms/{id}/status` | Chỉ gửi `status` khi trạng thái thay đổi. Các giá trị hợp lệ là `ACTIVE`, `CLEANING`, `MAINTENANCE` và `INACTIVE`. |
| `DELETE /api/rooms/{id}` | Xóa mềm sau xác nhận. Backend giữ số phòng đã xóa. Kafka cần phản hồi từ cả Booking và Availability để xác nhận phòng không còn được sử dụng. |

Số phòng tối đa 20 ký tự sau khi bỏ khoảng trắng hai đầu. Tầng là số nguyên từ 1 đến 2.147.483.647. Tên loại phòng tối đa 100 ký tự. Mô tả riêng tối đa 1.000 ký tự. Backend trả về mô tả loại phòng khi phòng không có mô tả riêng. Vì DTO không đánh dấu nguồn mô tả, biểu mẫu coi mô tả trùng với loại phòng là giá trị kế thừa và hiển thị nó dưới dạng gợi ý.

Thông tin và trạng thái được lưu bằng hai yêu cầu độc lập. Nếu thông tin đã lưu nhưng đổi trạng thái thất bại, chọn **Lưu trạng thái** để thử lại bước còn thiếu. Khi chỉ đổi trạng thái, giao diện bỏ qua PUT. Nếu JWT hết hạn khi ghi, hãy xác nhận lại sau khi phiên được làm mới.

### Kiểm tra giai đoạn 3.4

1. Từ `frontend`, chạy `npm.cmd run dev` khi Gateway đang hoạt động. Mở `/admin/rooms` bằng ADMIN. Kiểm tra tìm theo số phòng, lọc kết hợp hai danh sách, đổi số dòng, sắp xếp ID và tải lại trang.
2. Trong môi trường thử nghiệm, kiểm tra số phòng trùng, tầng bằng 0 và mô tả trên 1.000 ký tự. Thêm phòng với trạng thái **Bảo trì**, mở chi tiết rồi sửa loại phòng và trạng thái. Đối chiếu giá, sức chứa và số lượng trên Dashboard.
3. Hủy xóa rồi xác nhận xóa một phòng thử nghiệm chưa dùng. Thử xóa phòng có đơn đặt hoặc lượt giữ còn hiệu lực để kiểm tra lỗi 409. Nếu Backend không xác minh được tình trạng sử dụng, giao diện báo 503 bằng thông báo riêng và giữ phòng trong danh sách.
4. Kiểm tra trên điện thoại, chuyển VI/EN và thử ngắt mạng rồi nhấn **Thử lại**. CUSTOMER và RECEPTIONIST phải nhận trang 403.

Bài Playwright sau yêu cầu Gateway thử nghiệm tách biệt có loại phòng, Kafka, Booking và Availability. Bài này tạo phòng, ngắt lần gửi PATCH đầu tiên, thử lại, sửa và xóa mềm phòng vừa tạo. Đặt `PLAYWRIGHT_ADMIN_EMAIL` và `PLAYWRIGHT_ADMIN_PASSWORD` trong môi trường, cùng `API_GATEWAY_URL` nếu cần. Có thể đặt `PLAYWRIGHT_PORT` để chọn cổng Vite khác. Playwright dùng lại máy chủ đã chạy trên cổng đó nên cần kiểm tra đúng Gateway trước khi bật ghi.

```powershell
$env:PLAYWRIGHT_ROOM_WRITES = '1'
try { npm.cmd run test:e2e -- rooms.spec.ts } finally { Remove-Item Env:PLAYWRIGHT_ROOM_WRITES }
```

<details>
<summary>Các tệp Frontend của giai đoạn 3.4</summary>

| Thư mục | Tạo mới | Cập nhật |
| --- | --- | --- |
| frontend | | README.md, playwright.config.ts |
| src | | App.tsx |
| src/pages/admin | RoomsPage.tsx | DashboardPage.tsx, RoomTypesPage.tsx |
| src/components/admin | InventoryActions.tsx | AdminHeader.tsx, AdminSidebar.tsx, AdminFeedback.tsx |
| src/components/admin/rooms | RoomTable.tsx, RoomForm.tsx, RoomFilter.tsx, RoomDialog.tsx | |
| src/components/admin/roomTypes | | RoomTypeDialog.tsx, RoomTypeTable.tsx |
| src/hooks/admin | useRoomInventory.ts | useRoomTypes.ts |
| src/services | | auth/session.ts, room/roomService.ts |
| src/types | | room.ts |
| src/utils | adminRoom.ts | authRoutes.ts, authForm.ts |
| src/styles | admin-rooms.css | |
| src/i18n/locales | | vi.json, en.json |
| tests | adminRoom.test.ts | admin.test.ts, auth.test.ts |
| tests/e2e | rooms.spec.ts | admin.spec.ts |

</details>

## Quản lý khách hàng

ADMIN chọn **Khách hàng** trên thanh bên. Trang dùng chung `UsersPage` và các thành phần quản lý tài khoản. Bộ lọc `CUSTOMER` luôn có hiệu lực, kể cả khi URL chứa vai trò khác. Danh sách và chi tiết hiển thị ID, email và vai trò do Identity trả về.

| API qua Gateway | Phạm vi |
| --- | --- |
| `GET /api/users?role=CUSTOMER` | Phân trang từ 0, mặc định 10 dòng theo `id,desc`. Tham số `email` tìm theo một phần địa chỉ, không phân biệt hoa thường. |
| `GET /api/users/{id}` | Kiểm tra ID và vai trò của tài khoản khi mở chi tiết. Nếu không khớp, giao diện báo lỗi và ẩn dữ liệu. |
| `POST /api/auth/register` | Đăng ký tài khoản CUSTOMER qua API công khai với email tối đa 255 ký tự và mật khẩu từ 8 đến 64 ký tự. Không gửi mật khẩu xác nhận hoặc JWT của ADMIN. Phiên quản trị được giữ nguyên. |
| `DELETE /api/users/{id}` | Xác nhận trước khi xóa mềm tài khoản và thu hồi phiên. Hồ sơ Guest vẫn được giữ lại nếu đã tạo. Email đã dùng vẫn được dành riêng. |

Identity phát sự kiện `user.registered`. Guest tạo hồ sơ bất đồng bộ với ID trùng ID tài khoản. Vì vậy, thấy tài khoản trong danh sách chưa xác nhận được hồ sơ đã tồn tại. Không có API quản trị để kiểm tra trạng thái liên kết, xem, sửa hoặc xóa hồ sơ của khách khác.

`GET /api/guests/me` trả `id`, `full_name` và `phone` của người đang đăng nhập. `PUT /api/guests/me` yêu cầu `fullName` và `phone` khác rỗng, tối đa 120 và 32 ký tự. Cả hai đều dùng ID từ JWT. Trang quản trị không gọi các API này hoặc API nội bộ. Hiện chưa thể hiển thị họ tên, số điện thoại hay tìm khách theo tên.

### Kiểm tra giai đoạn 3.5

1. Khi Gateway đang chạy, từ `frontend` chạy `npm.cmd run dev`, mở `/admin/guests?role=ADMIN&size=5`, đăng nhập bằng ADMIN. Trong Network, kiểm tra mọi yêu cầu danh sách đều gửi `role=CUSTOMER`. Thử tìm theo email, sắp xếp, chuyển trang, tải lại và xóa bộ lọc.
2. Mở chi tiết và đối chiếu ID, email, vai trò. Thử chuyển VI/EN, thu màn hình còn 375 px và ngắt mạng rồi nhấn **Làm mới**. Kết nối lại và nhấn **Thử lại**.
3. Trên hệ thống thử nghiệm, thử email trùng, mật khẩu ngắn và xác nhận sai. Tạo tài khoản khách hàng với email mới. Kiểm tra phiên ADMIN vẫn hoạt động và tài khoản mới ở trang đầu. Mở rồi hủy xóa. Chỉ xác nhận xóa với tài khoản thử nghiệm vừa tạo, sau đó kiểm tra danh sách và số lượng trên Dashboard.
4. Khi đã đăng nhập bằng CUSTOMER hoặc RECEPTIONIST, mở trực tiếp `/admin/guests` để kiểm tra trang 403. Khi chưa đăng nhập, trình duyệt chuyển đến `/login`.

Để chạy Playwright với Gateway thật, đặt `PLAYWRIGHT_ADMIN_EMAIL` và `PLAYWRIGHT_ADMIN_PASSWORD` trong môi trường thử nghiệm, tắt `PLAYWRIGHT_DIST` và chạy lệnh dưới đây. Bài kiểm thử chỉ mở biểu mẫu, kiểm tra dữ liệu trống và hủy thao tác xóa. Cần ít nhất một tài khoản CUSTOMER để kiểm tra chi tiết và hộp thoại xóa.

```powershell
$env:PLAYWRIGHT_LIVE_API = '1'
try { npm.cmd run test:e2e -- guests.spec.ts } finally { Remove-Item Env:PLAYWRIGHT_LIVE_API }
```

<details>
<summary>Các tệp Frontend của giai đoạn 3.5</summary>

| Thư mục trong frontend | Tạo mới hoặc đổi tên | Cập nhật |
| --- | --- | --- |
| Gốc | | README.md |
| src | | App.tsx |
| src/pages/admin | | UsersPage.tsx |
| src/components/admin | | AdminHeader.tsx, AdminSidebar.tsx |
| src/components/admin/users | GuestProfileNotice.tsx, đổi CreateReceptionistModal.tsx thành CreateAccountModal.tsx | DeleteUserModal.tsx, UserDetailDrawer.tsx, UserFilter.tsx, UserTable.tsx |
| src/hooks/admin | | useUsers.ts, useUserSearch.ts |
| src/services/admin | | userService.ts |
| src/utils | | authForm.ts, authRoutes.ts, userSearch.ts |
| src/styles | | admin-users.css |
| src/i18n/locales | | vi.json, en.json |
| tests | | admin.test.ts |
| tests/e2e | guests.spec.ts | admin.spec.ts |

</details>

## Kiểm thử

Chạy từ `frontend` sau khi cài phụ thuộc.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
```

Vitest kiểm tra ngày tháng, giới hạn 365 đêm, tham số URL, khoảng giá, tiền tệ, phân trang, cấu trúc dữ liệu, ảnh và khóa dịch. Playwright tự khởi động hoặc dùng lại Vite ở cổng 5173, mặc định dùng Google Chrome đã cài. Có thể đặt `$env:PLAYWRIGHT_CHANNEL = 'msedge'` nếu máy dùng Microsoft Edge.

Chạy riêng `npm.cmd run test:e2e -- admin.spec.ts` để kiểm tra quản trị. Bộ kiểm thử này chặn mọi yêu cầu API trong trình duyệt. Nếu máy hạn chế truy cập localhost, sau khi build có thể dùng các lệnh sau để kiểm tra bản production mà không cần mở cổng.

```powershell
$env:PLAYWRIGHT_DIST = '1'
npm.cmd run test:e2e
Remove-Item Env:PLAYWRIGHT_DIST
```

Để kiểm tra kết nối thật từ giao diện qua Vite tới Gateway, chạy khi hệ thống Backend đã có phòng và hạng phòng. Bài kiểm tra lấy ID từ dữ liệu trả về, mở chi tiết, đối chiếu chi phí hai đêm và kiểm tra phản hồi Availability.

```powershell
$env:PLAYWRIGHT_LIVE_API = '1'
npm.cmd run test:e2e -- gateway.spec.ts
Remove-Item Env:PLAYWRIGHT_LIVE_API
```

## Tổ chức source

- `src/App.tsx` và `src/layouts/` chứa định tuyến và khung giao diện khách hàng, xác thực và quản trị.
- `src/pages/public/` chứa trang chủ, danh sách, chi tiết và trang 404.
- `src/components/` tách các thành phần dùng chung, trang chủ, biểu mẫu và phòng.
- `src/services/` chứa Axios Client và các service truy cập API. `src/hooks/` quản lý truy vấn TanStack Query.
- `src/types/` và `src/utils/` chứa kiểu dữ liệu, kiểm tra JSON, tìm kiếm, ngày tháng, ảnh và định dạng tiền.
- `src/i18n/locales/vi.json` và `en.json` chứa nội dung giao diện. Tiếng Việt là mặc định. Lựa chọn VI/EN lưu trong `localStorage` với khóa `luxury-hotel.language`. Nội dung do quản trị viên nhập giữ nguyên.
- `src/styles/` chứa màu sắc, kiểu chữ, bố cục và các quy tắc responsive với Tailwind CSS.
- `src/stores/` quản lý phiên, menu và hộp thoại bằng Zustand.
- `src/constants/hotel.ts` chứa địa chỉ, điện thoại, email minh họa, liên kết mạng xã hội và danh sách tiện ích. Cần thay thông tin minh họa trước khi dùng thực tế.
- `tests/` chứa kiểm thử Vitest và Playwright.

<details>
<summary>Các tệp của giai đoạn 3.1 và 3.2 trong thư mục frontend</summary>

#### Tạo mới

| Thư mục | Tệp |
| --- | --- |
| src/layouts | AdminLayout.tsx |
| src/pages/admin | DashboardPage.tsx, UsersPage.tsx |
| src/components/admin | AdminHeader.tsx, AdminSidebar.tsx, AdminFeedback.tsx, StatisticCard.tsx, RoleChart.tsx |
| src/components/admin/users | UserFilter.tsx, UserTable.tsx, UserIdentity.tsx, UserDetailDrawer.tsx, CreateReceptionistModal.tsx, DeleteUserModal.tsx |
| src/hooks/admin | useDashboard.ts, useUsers.ts, useUserSearch.ts |
| src/services/admin | userService.ts |
| src/utils | userSearch.ts |
| src/styles | admin.css, admin-users.css |
| tests | admin.test.ts |
| tests/e2e | admin.spec.ts, adminApi.ts |

#### Cập nhật

| Thư mục | Tệp |
| --- | --- |
| frontend | README.md |
| src | App.tsx |
| src/components/auth | AccountMenu.tsx |
| src/services | auth/session.ts, room/roomService.ts, roomType/roomTypeService.ts |
| src/utils | authRoutes.ts, authForm.ts |
| src/i18n/locales | vi.json, en.json |
| tests | auth.test.ts |
| tests/e2e | auth.spec.ts, browser.ts |

</details>

## Giới hạn hiện tại

Các mục quản trị đặt phòng, hóa đơn và doanh thu trên thanh bên đang tạm vô hiệu hóa. CUSTOMER chọn ngày và phòng trống, mở chi tiết rồi chọn **Đặt phòng → Giữ phòng và xem tiền cọc**. Hệ thống lưu thông tin liên hệ nếu thay đổi, tạo đơn và lấy tiền cọc do Billing tính. Mở lại đơn qua **Tài khoản → Đơn đặt phòng của tôi** để [thanh toán tiền cọc và theo dõi xác nhận](../docs/payos.md). Frontend không cần khóa payOS.
