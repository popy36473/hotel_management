# Dashboard quản trị khách sạn · Giai đoạn 3.8

## Xem báo cáo

Để xem riêng doanh thu, đăng nhập ADMIN và chọn **Báo cáo → [Thống kê doanh thu](http://localhost:5173/admin/revenue)**. Trang này dùng `GET /api/invoices/analytics/summary` để hiển thị doanh thu, cọc đã thu, công nợ, hai biểu đồ và giao dịch gần đây. Chọn một khoản thu hoặc hóa đơn còn nợ để xem chi tiết. Bộ lọc thời gian áp dụng cho các chỉ số, biểu đồ và giao dịch. Danh sách hóa đơn còn nợ hiển thị mọi kỳ.

Đăng nhập bằng tài khoản ADMIN và mở [Tổng quan](http://localhost:5173/admin). Bộ lọc mặc định là **30 ngày gần nhất**. Chọn **Hôm nay** sau lần cập nhật đầu tiên để kiểm tra mốc bắt đầu theo dõi công suất. Nút **Cách tính các chỉ số** giải thích phạm vi các số liệu ngay trên trang.

1. Đổi kỳ, kiểm tra ngày bắt đầu, ngày kết thúc và kỳ so sánh. Với **Tùy chọn ngày**, nhập hai ngày rồi chọn **Áp dụng**. Chọn **Làm mới** để cập nhật cả số liệu theo kỳ lẫn số liệu hiện tại.
2. Di chuột hoặc chạm vào biểu đồ để xem doanh thu và thực thu, số đơn, phân bổ trạng thái, công suất, năm loại phòng dẫn đầu, doanh thu tiền phòng và dịch vụ. Các điểm thiếu lịch sử có chú thích riêng.
3. Trong **Hoạt động gần đây**, mở một dòng đặt phòng hoặc lịch nhận, trả phòng để xem đơn tương ứng. Mở giao dịch hoặc khoản chưa thanh toán để xem hóa đơn. Chỉ xem với dữ liệu thật.
4. Trong Network, các yêu cầu báo cáo là GET. Nếu một nguồn lỗi, dùng **Thử lại**. Các mục độc lập vẫn có thể xem. Khi Guest lỗi, lịch hôm nay dùng mã khách.
5. Tài khoản CUSTOMER và RECEPTIONIST không có quyền xem trang. Với API báo cáo, không có JWT hợp lệ nhận 401. JWT của hai vai trò này nhận 403.

## Thời gian và cách tính

Ngày theo `Asia/Ho_Chi_Minh`. Có bảy lựa chọn gồm hôm nay, 7 ngày, 30 ngày, tháng này, tháng trước, năm nay và khoảng tùy chọn. Tháng này và năm nay tính đến hôm nay. Hai mốc `from` và `to` đều thuộc kỳ, tối đa 366 ngày và không vượt quá hôm nay. Truy vấn thời điểm lấy từ 00:00 ngày đầu đến trước 00:00 ngày sau ngày cuối. Biểu đồ nhóm theo ngày khi kỳ dài tối đa 62 ngày và theo tháng khi dài hơn.

Kỳ so sánh là khoảng liền trước có cùng số ngày. Mức thay đổi bằng `100 × (kỳ này − kỳ trước) / kỳ trước`, làm tròn một chữ số thập phân. Không tính nếu thiếu dữ liệu hoặc mẫu số bằng 0. Bộ lọc áp dụng cho số liệu theo kỳ. Tình trạng phòng, danh sách hóa đơn mở, tài khoản và danh mục phản ánh thời điểm xem. Lịch nhận, trả phòng luôn dùng ngày hôm nay tại khách sạn.

| Chỉ số | Cách xác định |
|---|---|
| Tổng doanh thu | Cộng tiền phòng và dịch vụ một lần trên mỗi hóa đơn đã trả phòng trong kỳ. Dùng ngày trả thực tế của Booking chuyển qua `booking.checked-out`. Gồm `BALANCE_DUE`, `SETTLED` và trường hợp thừa tiền `REFUND_PENDING` có ngày trả thực. Loại đơn hủy. |
| Tiền phòng, dịch vụ | Tổng riêng `room_total` và `extras` của các hóa đơn trên. `extras` đã gồm các khoản phí nên không cộng lại từng dòng. |
| Tổng tiền thực thu | Tổng cọc đã được Billing xác nhận qua webhook hợp lệ theo ngày ghi nhận `credited_at`. Mỗi booking có tối đa một khoản cọc. Giá trị này được trình bày riêng, không cộng vào doanh thu. |
| Còn phải thu | Cộng số dư dương từng hóa đơn còn nợ sau trả phòng trong kỳ. Mỗi số dư bằng `max(0, tiền phòng + dịch vụ − cọc PAID)`. Trường hợp không thể xác định dư nợ thì ẩn tổng bị ảnh hưởng. |
| Đơn đặt phòng | Đếm tất cả đơn tạo trong kỳ theo `created`, nhóm theo trạng thái hiện tại. Chờ cọc, đã xác nhận, đã hủy lần lượt là `PENDING`, `CONFIRMED`, `CANCELLED`. Hết hạn, đã nhận phòng, đã trả phòng là các nhóm riêng. |
| Loại phòng được đặt nhiều nhất | Năm loại có nhiều đơn `CONFIRMED`, `CHECKED_IN`, `CHECKED_OUT` tạo trong kỳ. Lưu tên loại và số phòng tại thời điểm đặt. Báo riêng số đơn thiếu loại phòng gốc. |
| Tổng số phòng | Đếm phòng chưa xóa. Thống kê riêng theo trạng thái đang hoạt động, bảo trì, dọn phòng và ngừng hoạt động. |
| Phòng đang sử dụng | Đếm số mã phòng khác nhau có đơn `CHECKED_IN` tại thời điểm xem. |
| Phòng trống, giữ chỗ, đã đặt | Từ tập phòng `ACTIVE` loại phòng đang có khách, phòng có chỗ giữ còn hiệu lực và phòng đã được đặt cho đêm nay. Mỗi phòng chỉ được loại một lần. Tách riêng chỗ giữ tạm với chỗ đã xác nhận. |
| Công suất | `100 × tổng đêm phòng thực dùng / tổng đêm phòng khai thác được`. Mỗi phòng tính tối đa một lần mỗi đêm, từ ngày nhận thực tế đến trước ngày trả thực tế. Khách còn ở được tính cả đêm nay. Chưa nhận phòng thì chưa tính. Mẫu số cộng số phòng hoạt động mỗi ngày theo lịch sử Hotel, loại đêm bảo trì, dọn phòng, ngừng hoạt động và phòng đã xóa. |
| Tổng khách hàng | `totalElements` của Identity với `role=CUSTOMER`, loại tài khoản đã xóa. Thẻ số tài khoản và các vai trò khác cũng dùng tổng từ Backend. |
| Hoạt động | Tối đa năm dòng mỗi danh sách. Đơn mới và khoản cọc mới lọc theo kỳ. Khách đến là đơn đã xác nhận có ngày đến hôm nay. Khách đi là đơn đang ở có ngày đi hôm nay. Nợ sau trả phòng được ưu tiên trong danh sách hóa đơn mở, sau đó là các khoản còn thiếu của đơn đã cọc hoặc đang chờ cọc còn hạn. |

### Giới hạn dữ liệu

- Billing hiện có giao dịch cọc payOS. Chưa có sổ giao dịch thu số dư cuối kỳ hay sự kiện hoàn tiền hoàn tất. Số thực thu là tổng tiền đã ghi nhận trước hoàn tiền. Khoản đã thu rồi chuyển sang đối soát được đánh dấu riêng. Khoản gửi thẳng vào `REVIEW` không có mốc xác nhận sẽ không cộng vào thực thu. Không suy đoán tiền cọc từ tỷ lệ 30%.
- Hóa đơn và cọc trước khi có mốc thời gian được báo riêng. Nếu thiếu lịch sử cho một kỳ, thẻ liên quan hiển thị **Chưa có dữ liệu**. Kỳ đủ dữ liệu và không phát sinh có tổng bằng 0. Ngày đầu triển khai chỉ ghi nhận sự kiện mới từ thời điểm nâng cấp. Không suy ra ngày thu từ hạn giữ phòng hay ngày trả thực từ lịch dự kiến.
- Hotel bắt đầu lưu số phòng hoạt động khi chạy V5. Mốc hàng ngày phản ánh các thay đổi đến cuối ngày hoặc đến lúc xem nếu là hôm nay. Thiếu lịch sử, số đêm thực dùng vượt số đêm khai thác hoặc mẫu số cả kỳ bằng 0 thì không tính tỷ lệ. Không dùng số phòng hôm nay cho đêm trước khi có lịch sử.
- Booking và Billing đồng bộ qua Kafka. Doanh thu có thể cập nhật sau trạng thái trả phòng. Việc tải Dashboard không gọi payOS, không tạo link, không sửa đơn và không tự xác nhận thanh toán.

## API và phạm vi truy cập

Năm API GET mới dùng JWT ADMIN qua Gateway. Các endpoint `summary` nhận cùng tham số `?from=YYYY-MM-DD&to=YYYY-MM-DD`. Frontend kiểm tra dữ liệu trả về trong `ApiResponse.data`. Tiền trong báo cáo là chuỗi số nguyên VNĐ để tổng lớn vẫn chính xác khi dùng `BigInt`.

| API mới | Dữ liệu |
|---|---|
| `/api/invoices/analytics/summary` | Doanh thu, thực thu, dư nợ, cọc mới, hóa đơn chưa thanh toán, mốc lịch sử và số liệu cần đối soát |
| `/api/bookings/analytics/summary` | Đơn theo ngày, phân bổ trạng thái của hai kỳ, đêm đã sử dụng, loại phòng, phòng đang ở và đơn mới |
| `/api/rooms/analytics/summary` | Số phòng theo trạng thái, ngày bắt đầu theo dõi và số đêm phòng có thể khai thác |
| `/api/bookings/analytics/availability` | Phòng trống, giữ tạm và đặt trước chưa nhận phòng đêm nay |
| `/api/bookings/analytics/today` | Danh sách nhận, trả phòng hôm nay và tên khách nếu truy xuất được |

Booking dùng ba API nội bộ mới với cơ chế xác thực nội bộ hiện có. Các đường dẫn này không được định tuyến ra Gateway.

| API nội bộ | Chủ dữ liệu | Phạm vi |
|---|---|---|
| `GET /internal/analytics/active-rooms` | Hotel | Mã phòng đang hoạt động |
| `GET /internal/analytics/blocks?day=YYYY-MM-DD` | Availability | Phòng đã đặt và chỗ giữ còn hiệu lực của một đêm |
| `POST /internal/analytics/guest-names` | Guest | Đọc tên một lần theo tối đa 10 mã khách, không lấy điện thoại hoặc email |

Các API dùng lại gồm `GET /api/users` cho tổng theo vai trò và năm tài khoản mới, `GET /api/room-types` cho tổng và năm mức giá đầu tiên theo giá tăng dần. Nếu API Hotel mới trả 404 trong lúc nâng cấp, thẻ cũ dùng tổng phân trang của `GET /api/rooms`. Booking tận dụng phản hồi `GET /internal/rooms/{id}` lúc đặt phòng để lưu thông tin phòng. Trang báo cáo không tải toàn bộ danh sách đặt phòng hay gọi lần lượt từng hóa đơn.

Mỗi service chỉ truy vấn dữ liệu của mình. Các truy vấn tổng hợp đọc hai kỳ, tối đa 732 ngày, trong giao dịch chỉ đọc với giới hạn 5 giây. Từng yêu cầu thống kê của trình duyệt có giới hạn 8 giây, khóa bộ nhớ đệm theo phiên và ngày, hủy khi rời màn hình hoặc đổi kỳ. Lỗi xác thực của kết nối nội bộ lấy phòng trống trả về 503 để tránh làm mất phiên ADMIN.

## Khởi động local sau khi cập nhật

Giữ Docker cho PostgreSQL, Kafka và Kafka UI. Chạy các ứng dụng Spring Boot qua IntelliJ theo thứ tự sau khi cần khởi động lại toàn bộ.

1. Eureka.
2. Identity, Hotel, Guest và Availability.
3. Billing bằng [cấu hình IntelliJ đã có](../.run/BillingApplication.run.xml), sau đó Booking.
4. Notification và API Gateway.
5. Chạy `npm run dev` trong `frontend` và mở `/admin`.

Các module có thay đổi trực tiếp cần nạp lại là Hotel, Guest, Availability, Billing, Booking và Gateway. Biên dịch lại `shared` cùng các module sử dụng nó. Nếu Identity và Notification vẫn đang chạy mã cũ, khởi động lại để dùng cùng phiên bản thư viện. Eureka không có thay đổi. Sự kiện trả phòng có thêm trường tùy chọn `checkedOutAt`. Nên nạp Billing trước khi Booking phát sự kiện mới.

Flyway sẽ áp dụng bốn migration mới khi các service tương ứng khởi động. Availability V4 thêm chỉ mục tra cứu đêm phòng. Hotel V5 lưu mốc số phòng khai thác. Booking V6 lưu mốc nhận, trả và thông tin phòng lúc đặt. Billing V7 lưu ngày trả thực, thời điểm xác nhận cọc và mốc bắt đầu báo cáo.

## Kiểm thử ngày 26/12/2026

| Lệnh | Kết quả |
|---|---|
| `npm run build` trong `frontend` | Thành công. Dashboard khoảng 26 kB, biểu đồ tải riêng khoảng 482 kB. Vite còn cảnh báo gói chính khoảng 872 kB sau thu gọn, trước gzip. |
| `npm run lint` | Đạt, không cảnh báo ESLint |
| `npm run test` | 50/50 bài Vitest đạt |
| `npm run test:e2e` trên bản build cô lập | 52 đạt, 4 bỏ qua. Trong đó 7 bài Dashboard và Thống kê doanh thu đạt. Kiểm tra các chiều rộng từ 320 đến 1440 px và hai ngôn ngữ. |
| `.\gradlew.bat --offline --max-workers=3 build --rerun-tasks --continue` | JDK 21, 225 bài đạt. Gateway 3, Availability 4, Billing 22, Booking 22, Guest 1, Hotel 78, Identity 81, Shared 14. Eureka và Notification không có bài test riêng. |

Kiểm thử gồm cọc hợp lệ, trùng webhook và sự kiện, cọc chuyển đối soát sau khi hủy, thừa tiền, dịch vụ, thiếu ngày, năm nhuận, ranh giới nửa đêm, phòng bảo trì, quyền ADMIN ở Gateway và các service, dữ liệu rỗng và lỗi từng nguồn. Bài hóa đơn kiểm tra lỗi 502 chờ đúng phản hồi gửi phí trước khi kiểm tra khóa gửi lại.

Đã chạy thêm 30 script migration của năm service trên PostgreSQL 17.5 trong bộ nhớ (PGlite), mỗi service một schema, cùng truy vấn tổng hợp lấy từ mã nguồn. Với 30.000 đơn cũ nằm ngoài hai kỳ, số cặp bị loại tại bước nối ngày giảm từ 21.961.462 xuống 1.462 sau khi lọc theo thời gian lưu trú. Kết quả 732 ngày giữ nguyên. Đây là phép đo với dữ liệu kiểm thử cách ly.

Playwright dùng `PLAYWRIGHT_DIST=1` và tắt `PLAYWRIGHT_LIVE_API`, `PLAYWRIGHT_ROOM_WRITES`, `PLAYWRIGHT_ROOM_TYPE_WRITES`. Bốn bài bỏ qua cần Gateway cho danh mục công khai, danh sách khách hàng hoặc quyền ghi phòng và loại phòng. Không tạo giao dịch hay sửa dữ liệu thật.

Khi kiểm tra riêng mục Thống kê doanh thu, Vite, Gateway và Billing đang chạy. Đã thử điều hướng trên Vite với dữ liệu kiểm thử được chặn tại trình duyệt. GET báo cáo thật không kèm JWT trả 401 trên cả ba cổng 5173, 8080 và 8086. Chưa đối chiếu số liệu bằng phiên ADMIN thật.

## File thuộc giai đoạn 3.8

Bảng liệt kê các tệp đã thao tác trong quá trình triển khai. Thư mục làm việc không có metadata `.git` để chạy đối chiếu bằng Git. Các tệp có liên kết đến đường dẫn đầy đủ.

| Phạm vi | Tạo mới | Chỉnh sửa |
|---|---|---|
| Frontend, điều hướng doanh thu | — | [App.tsx](../frontend/src/App.tsx), [AdminSidebar.tsx](../frontend/src/components/admin/AdminSidebar.tsx), [AdminHeader.tsx](../frontend/src/components/admin/AdminHeader.tsx), [admin.css](../frontend/src/styles/admin.css), [authRoutes.ts](../frontend/src/utils/authRoutes.ts), [admin.test.ts](../frontend/tests/admin.test.ts) |
| api-gateway | — | [Routing.java](../api-gateway/src/main/java/vn/hotel/gateway/Routing.java), [RoomRoutingTest.java](../api-gateway/src/test/java/vn/hotel/gateway/RoomRoutingTest.java) |
| availability-service | [RoomBlockController.java](../availability-service/src/main/java/vn/hotel/availability/controller/RoomBlockController.java), [V4__night_blocks.sql](../availability-service/src/main/resources/db/migration/V4__night_blocks.sql) | [NightRepository.java](../availability-service/src/main/java/vn/hotel/availability/repository/NightRepository.java), [AvailabilityTest.java](../availability-service/src/test/java/vn/hotel/availability/AvailabilityTest.java) |
| billing-service | [InvoiceAnalyticsController.java](../billing-service/src/main/java/vn/hotel/billing/controller/InvoiceAnalyticsController.java), [InvoiceAnalytics.java](../billing-service/src/main/java/vn/hotel/billing/dto/response/InvoiceAnalytics.java), [InvoiceAnalyticsRepository.java](../billing-service/src/main/java/vn/hotel/billing/repository/InvoiceAnalyticsRepository.java), [V7__invoice_analytics.sql](../billing-service/src/main/resources/db/migration/V7__invoice_analytics.sql), [InvoiceAnalyticsApiTest.java](../billing-service/src/test/java/vn/hotel/billing/InvoiceAnalyticsApiTest.java), [InvoiceAnalyticsTest.java](../billing-service/src/test/java/vn/hotel/billing/InvoiceAnalyticsTest.java) | [Deposit.java](../billing-service/src/main/java/vn/hotel/billing/entity/Deposit.java), [Invoice.java](../billing-service/src/main/java/vn/hotel/billing/entity/Invoice.java), [DepositService.java](../billing-service/src/main/java/vn/hotel/billing/payment/DepositService.java), [BillingServiceImpl.java](../billing-service/src/main/java/vn/hotel/billing/service/impl/BillingServiceImpl.java), [DepositTest.java](../billing-service/src/test/java/vn/hotel/billing/DepositTest.java) |
| booking-service | [BookingAnalyticsController.java](../booking-service/src/main/java/vn/hotel/booking/controller/BookingAnalyticsController.java), [BookingAnalytics.java](../booking-service/src/main/java/vn/hotel/booking/dto/response/BookingAnalytics.java), [BookingAnalyticsRepository.java](../booking-service/src/main/java/vn/hotel/booking/repository/BookingAnalyticsRepository.java), [V6__stay_analytics.sql](../booking-service/src/main/resources/db/migration/V6__stay_analytics.sql), [BookingAnalyticsApiTest.java](../booking-service/src/test/java/vn/hotel/booking/BookingAnalyticsApiTest.java), [BookingAnalyticsTest.java](../booking-service/src/test/java/vn/hotel/booking/BookingAnalyticsTest.java) | [AvailabilityClient.java](../booking-service/src/main/java/vn/hotel/booking/client/AvailabilityClient.java), [GuestClient.java](../booking-service/src/main/java/vn/hotel/booking/client/GuestClient.java), [HotelClient.java](../booking-service/src/main/java/vn/hotel/booking/client/HotelClient.java), [RoomPrice.java](../booking-service/src/main/java/vn/hotel/booking/dto/response/RoomPrice.java), [Booking.java](../booking-service/src/main/java/vn/hotel/booking/entity/Booking.java), [BookingServiceImpl.java](../booking-service/src/main/java/vn/hotel/booking/service/impl/BookingServiceImpl.java), [BookingPaymentFlowTest.java](../booking-service/src/test/java/vn/hotel/booking/BookingPaymentFlowTest.java) |
| docs | [admin-analytics.md](../docs/admin-analytics.md) | — |
| Frontend, phụ thuộc | — | [package-lock.json](../frontend/package-lock.json), [package.json](../frontend/package.json) |
| Frontend, thành phần giao diện | [Activity.tsx](../frontend/src/components/admin/analytics/Activity.tsx), [Charts.tsx](../frontend/src/components/admin/analytics/Charts.tsx), [DateFilter.tsx](../frontend/src/components/admin/analytics/DateFilter.tsx), [LiveInventory.tsx](../frontend/src/components/admin/analytics/LiveInventory.tsx), [Metrics.tsx](../frontend/src/components/admin/analytics/Metrics.tsx), [Panel.tsx](../frontend/src/components/admin/analytics/Panel.tsx) | [RoleChart.tsx](../frontend/src/components/admin/RoleChart.tsx), [StatisticCard.tsx](../frontend/src/components/admin/StatisticCard.tsx) |
| Frontend, dữ liệu | [useAnalytics.ts](../frontend/src/hooks/admin/useAnalytics.ts), [analyticsService.ts](../frontend/src/services/admin/analyticsService.ts), [analytics.ts](../frontend/src/utils/analytics.ts), [analyticsDates.ts](../frontend/src/utils/analyticsDates.ts) | [useDashboard.ts](../frontend/src/hooks/admin/useDashboard.ts), [session.ts](../frontend/src/services/auth/session.ts), [bookingService.ts](../frontend/src/services/booking/bookingService.ts), [roomTypeService.ts](../frontend/src/services/roomType/roomTypeService.ts) |
| Frontend, trang và ngôn ngữ | [admin-analytics.css](../frontend/src/styles/admin-analytics.css) | [en.json](../frontend/src/i18n/locales/en.json), [vi.json](../frontend/src/i18n/locales/vi.json), [DashboardPage.tsx](../frontend/src/pages/admin/DashboardPage.tsx), [InvoicesPage.tsx](../frontend/src/pages/admin/InvoicesPage.tsx) |
| Frontend, kiểm thử | [analytics.test.ts](../frontend/tests/analytics.test.ts), [analytics.spec.ts](../frontend/tests/e2e/analytics.spec.ts) | [admin.spec.ts](../frontend/tests/e2e/admin.spec.ts), [invoices.spec.ts](../frontend/tests/e2e/invoices.spec.ts) |
| guest-service | [GuestNameTest.java](../guest-service/src/test/java/vn/hotel/guest/GuestNameTest.java) | [GuestController.java](../guest-service/src/main/java/vn/hotel/guest/controller/GuestController.java), [GuestRepository.java](../guest-service/src/main/java/vn/hotel/guest/repository/GuestRepository.java) |
| hotel-service | [RoomAnalyticsController.java](../hotel-service/src/main/java/vn/hotel/hotel/controller/RoomAnalyticsController.java), [InventoryAnalytics.java](../hotel-service/src/main/java/vn/hotel/hotel/dto/response/InventoryAnalytics.java), [RoomAnalyticsRepository.java](../hotel-service/src/main/java/vn/hotel/hotel/repository/RoomAnalyticsRepository.java), [V5__capacity_history.sql](../hotel-service/src/main/resources/db/migration/V5__capacity_history.sql) | [RoomRepository.java](../hotel-service/src/main/java/vn/hotel/hotel/repository/RoomRepository.java), [RoomServiceImpl.java](../hotel-service/src/main/java/vn/hotel/hotel/service/impl/RoomServiceImpl.java), [RoomApiTest.java](../hotel-service/src/test/java/vn/hotel/hotel/RoomApiTest.java), [RoomServiceImplTest.java](../hotel-service/src/test/java/vn/hotel/hotel/service/RoomServiceImplTest.java) |
| shared | [AnalyticsRange.java](../shared/src/main/java/vn/hotel/shared/AnalyticsRange.java), [RoomBlock.java](../shared/src/main/java/vn/hotel/shared/RoomBlock.java), [AnalyticsRangeTest.java](../shared/src/test/java/vn/hotel/shared/AnalyticsRangeTest.java) | [Event.java](../shared/src/main/java/vn/hotel/shared/Event.java), [Guard.java](../shared/src/main/java/vn/hotel/shared/Guard.java) |
