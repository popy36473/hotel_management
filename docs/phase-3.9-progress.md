# Giai đoạn 3.9 · 26/12/2026

## Khảo sát
Workspace thiếu .git. 3.1–3.6 không có bảng ánh xạ từng mốc. Source có tài khoản, khách, loại phòng/phòng, giữ chỗ, đặt phòng, cọc payOS và nghiệp vụ lễ tân. 3.7 có hóa đơn theo booking, in, phí, check-in/out. 3.8 có Analytics theo ngày Việt Nam, số thu mới tính cọc. Check-out cũ cho phép nợ. Gateway đã route invoices và payments. Notification nghe booking.checked-out.
Đang làm 3.9. Chỉ kiểm thử cô lập, chưa chạy migration production.
## Dữ liệu và Booking
Flyway V8, Invoice, InvoiceResponse/Mapper, BillingServiceImpl, ChargeRequest/BillingController. ID hóa đơn chính là booking_id. Số nguyên VNĐ. BookingClient và StayBillingController kiểm tra lưu trú. BookingServiceImpl dùng BillingClient trước release. Freeze bền vững, retry cùng booking nếu release lỗi. Đang làm xử lý thanh toán và test.
## Billing
FinalPaymentController/Service, PaymentProvider, PayOSProvider và DepositService. Tách dải mã 16 chữ số, khóa invoice, lưu mã trước khi gọi SDK, webhook có chữ ký mới ghi thu. Đối soát giao dịch muộn. Đang kiểm thử H2 và làm Analytics/UI.
## Analytics
Build đầu tiên Booking/Billing thành công JDK 21. V8 thêm view invoice_receipts, InvoiceAnalytics/Repository tổng hợp theo ngày, mục đích, phương thức. analyticsService, Metrics, Activity và locales hiển thị số liệu. Đang kiểm thử phần mới.
## Kiểm thử nghiệp vụ
Gradle build cả hai module qua sau khi cập nhật InvoiceAnalyticsApiTest. DepositTest, BookingPaymentFlowTest kiểm tra thiếu tiền, thu tiền, giao dịch muộn/trùng, từ chối release, báo cáo. Đang hoàn thiện modal và quyền lễ tân.
## Frontend
App, RoleRoute, AccountPage, AdminSidebar, authRoutes, session, invoiceService, InvoiceActionModal, InvoicePage, InvoicesPage, settlement.ts, Settlement.tsx và admin-invoices.css. QR lấy dữ liệu payOS, polling trạng thái nội bộ 5 giây. Đang chạy npm.
## Kiểm thử giao diện
Npm build, lint và 53 Vitest qua. Playwright dist lần đầu 7/8. Mốc hết hạn giả cách hơn giới hạn setTimeout, sửa fixture đúng 15 phút. Chuyển polling sang kiểm tra nhà cung cấp mỗi 12 giây. Thêm FinalPaymentRaceTest với hai transaction H2.
## Cạnh tranh và QR
Hai transaction độc lập trên H2 chỉ tạo một dòng, có tính hoàn tiền. Chrome 8/8 hóa đơn dùng dist. Bổ sung kiểm tra QR hết hạn, không thu bằng lookup, badge và kiểm thử Dashboard. Chờ chạy lại toàn bộ.

## Bàn giao 3.9

### Hợp đồng HTTP

Gateway đã có route. ADMIN và RECEPTIONIST dùng JWT trên các đường dẫn sau. Hệ thống hiện có một khách sạn, Booking trả danh sách toàn khách sạn cho hai vai trò này. CUSTOMER chỉ xem chi tiết hóa đơn của chính mình theo API cũ.

| Phương thức | Đường dẫn | Mục đích |
|---|---|---|
| GET | /api/invoices/booking/{id}/balance | Tổng, cọc, dịch vụ, đã thu ròng, đã hoàn, dư nợ và lịch sử |
| GET | /api/invoices/booking/{id}/payments | Cùng snapshot, gồm mã giao dịch, thời gian, nhân viên và QR đang chờ |
| GET | /api/invoices/booking/{id}/payments/status | Tra cứu payOS nếu có QR chờ. Không ghi thu bằng lookup |
| POST | /api/invoices/booking/{id}/payments/cash | tendered là tiền khách đưa, expected là số dư vừa xem để phát hiện thay đổi |
| POST | /api/invoices/booking/{id}/payments/payos | Không nhận số tiền từ trình duyệt |
| POST | /api/invoices/booking/{id}/items | API cũ, thêm Idempotency-Key |
| POST | /api/bookings/{id}/check-out | API cũ, yêu cầu Billing khóa hóa đơn trước khi release |

Ba POST trong Billing cần header Idempotency-Key dài 8–80 ký tự gồm chữ ASCII, số, dấu gạch ngang hoặc gạch dưới. Gửi lại đúng khóa cho cùng thao tác. Dùng UUID mới cho thao tác mới. Ví dụ body tiền mặt {"tendered":2000000,"expected":1600000}. Số dư do Billing tính. Các API nội bộ GET /internal/bookings/{id}/checked-in-total và POST /internal/invoices/{id}/freeze?total=... dùng cơ chế X-Internal sẵn có. Webhook vẫn POST /api/payments/payos/webhook.

### Dữ liệu và kiểm soát

- V8 thêm final_paid, refunded, pending_code, frozen, reviewing vào invoices. Giữ booking_deposits, tạo final_payments, payment_reviews, sequence final_order và view invoice_receipts. Chưa áp dụng vào PostgreSQL đang chạy.
- Tổng thu ròng = cọc PAID + thanh toán cuối kỳ PAID − hoàn đã xác nhận. Số dư = tiền phòng + phí − thu ròng. Không tính REFUND_PENDING là đã hoàn. Bản cũ không có nguồn xác nhận hoàn tất nên refunded mặc định 0. Chưa có API nhập hoặc tự động hoàn tiền. Không suy đoán phân bổ trên hóa đơn legacy PAID.
- Chỉ thu cuối kỳ khi CHECKED_IN, khớp tổng phòng. Trong lúc chờ QR, khóa thêm phí và thu tiền mặt. QR có hạn 15 phút. Poll 12 giây khi mở modal, ngừng khi đóng, hết hạn, đối soát hoặc hoàn tất. Sau hết hạn, dùng Kiểm tra lại trạng thái. Chỉ mở thu lại khi payOS xác nhận link đã đóng và chưa nhận tiền.
- Giao dịch lệch, muộn, thêm tham chiếu mới sau khi thu, hoặc mất liên kết cần đối soát. So sánh order_code, link_id, booking_id, amount, payment_reference và payment_reviews với kênh payOS. Không thu lại nếu chưa xác định. Nếu tạo QR bị timeout hoặc payOS báo đã nhận nhưng webhook chưa tới, giữ trạng thái chờ. Chưa có màn hình xử lý dứt điểm các ngoại lệ.
- Khi Billing xác minh xong sẽ khóa bền vững. Nếu Availability lỗi, thử lại Check-out cho cùng booking. Khóa không tự hết hạn. Booking giữ cơ chế release và outbox booking.checked-out, Billing chuyển SETTLED, Notification nghe topic cũ. Các service dùng transaction riêng. Không có transaction phân tán cho release và commit Booking. Nếu tiền đến sau khi khóa cần đối soát thủ công. Không thêm trạng thái dọn phòng riêng.
- Dashboard ghi doanh thu theo ngày trả thực và tổng thu trước hoàn theo ngày nhận, giờ Việt Nam. Công nợ hiện tại tính các đơn đã cọc còn thiếu, không chỉ 5 dòng gần nhất.

### Kiểm thử đã chạy

- JDK 21, gradlew.bat :billing-service:test :booking-service:test :billing-service:build :booking-service:build. Billing 29 và Booking 22, không lỗi, không bỏ qua. Flyway trên H2 PostgreSQL mode, giao dịch giả và mock payOS. Có hai luồng độc lập tranh cùng số dư.
- frontend chạy npm run build, npm run lint, npm test (53/53). Vite cảnh báo kích thước chunk. PLAYWRIGHT_DIST=1 chạy npm run test:e2e -- analytics.spec.ts invoices.spec.ts (15/15 Chrome, dist và API giả, không mở server).
- Chưa chạy cả cụm thật, PostgreSQL thực, Eureka/Feign liên service thật, Kafka, tunnel, webhook Production hoặc chuyển tiền. Không sửa .env, không đổi port, không khởi động/dừng service, không commit.

### Việc tiếp theo khi triển khai local

1. Reload Gradle trong IntelliJ vì Billing thêm OpenFeign. Tránh thao tác trả phòng khi chưa cập nhật đủ cả hai service. Restart Billing bằng cấu hình .run/BillingApplication.run.xml hiện có và Booking. Kiểm tra Flyway V8 và Eureka. Không cần thay đổi Gateway, Notification, Availability hoặc Docker.
2. Nếu frontend đang chạy, tải lại trang. Nếu chưa, dùng npm run dev tại frontend. Vào /admin/invoices bằng ADMIN hoặc RECEPTIONIST. Dùng đơn thử đã cọc, đúng ngày check-in. Thêm dịch vụ, kiểm tra số dư và nút Trả phòng đang khóa.
3. Với đơn thử tiền mặt, nhập thiếu rồi nhập đủ, soát tiền thừa và xác nhận. Kiểm tra lịch sử, nhân viên, in và trả phòng. Chờ đồng bộ rồi kiểm tra SETTLED, phòng khả dụng và Dashboard.
4. Với đơn thử khác, chủ tài khoản tự kiểm tra QR Production khi sẵn sàng. Đối chiếu số tiền, người nhận và hạn. Redirect không xác nhận thu. Chờ webhook rồi kiểm tra lịch sử, Check-out và số liệu Dashboard. Không dùng đơn khách thật để thử.

### Danh sách file source và test

- docs/phase-3.9-progress.md
- billing-service/build.gradle
- billing-service/src/main/java/vn/hotel/billing/BillingApplication.java
- billing-service/src/main/java/vn/hotel/billing/controller/BillingController.java
- billing-service/src/main/java/vn/hotel/billing/controller/FinalPaymentController.java
- billing-service/src/main/java/vn/hotel/billing/dto/request/ChargeRequest.java
- billing-service/src/main/java/vn/hotel/billing/dto/response/InvoiceAnalytics.java
- billing-service/src/main/java/vn/hotel/billing/dto/response/InvoiceResponse.java
- billing-service/src/main/java/vn/hotel/billing/entity/Invoice.java
- billing-service/src/main/java/vn/hotel/billing/mapper/InvoiceMapper.java
- billing-service/src/main/java/vn/hotel/billing/payment/BookingClient.java
- billing-service/src/main/java/vn/hotel/billing/payment/DepositService.java
- billing-service/src/main/java/vn/hotel/billing/payment/FinalPaymentService.java
- billing-service/src/main/java/vn/hotel/billing/payment/PayOSProvider.java
- billing-service/src/main/java/vn/hotel/billing/payment/PaymentProvider.java
- billing-service/src/main/java/vn/hotel/billing/repository/InvoiceAnalyticsRepository.java
- billing-service/src/main/java/vn/hotel/billing/service/impl/BillingServiceImpl.java
- billing-service/src/main/resources/db/migration/V8__final_payments.sql
- billing-service/src/test/java/vn/hotel/billing/DepositServiceTest.java
- billing-service/src/test/java/vn/hotel/billing/DepositTest.java
- billing-service/src/test/java/vn/hotel/billing/FinalPaymentRaceTest.java
- billing-service/src/test/java/vn/hotel/billing/InvoiceAnalyticsApiTest.java
- billing-service/src/test/java/vn/hotel/billing/PayOSProviderTest.java
- booking-service/src/main/java/vn/hotel/booking/client/BillingClient.java
- booking-service/src/main/java/vn/hotel/booking/controller/StayBillingController.java
- booking-service/src/main/java/vn/hotel/booking/service/impl/BookingServiceImpl.java
- booking-service/src/test/java/vn/hotel/booking/BookingPaymentFlowTest.java
- booking-service/src/test/java/vn/hotel/booking/service/BookingServiceImplTest.java
- frontend/src/App.tsx
- frontend/src/components/admin/AdminSidebar.tsx
- frontend/src/components/admin/analytics/Activity.tsx
- frontend/src/components/admin/analytics/Metrics.tsx
- frontend/src/components/admin/invoices/InvoiceActionModal.tsx
- frontend/src/components/admin/invoices/InvoiceFields.tsx
- frontend/src/components/admin/invoices/Settlement.tsx
- frontend/src/i18n/locales/en.json
- frontend/src/i18n/locales/vi.json
- frontend/src/pages/admin/InvoicePage.tsx
- frontend/src/pages/admin/InvoicesPage.tsx
- frontend/src/pages/customer/AccountPage.tsx
- frontend/src/routes/RoleRoute.tsx
- frontend/src/services/admin/analyticsService.ts
- frontend/src/services/admin/invoiceService.ts
- frontend/src/services/admin/settlement.ts
- frontend/src/services/api/json.ts
- frontend/src/services/auth/session.ts
- frontend/src/styles/admin-analytics.css
- frontend/src/styles/admin-invoices.css
- frontend/src/utils/authRoutes.ts
- frontend/tests/e2e/analytics.spec.ts
- frontend/tests/e2e/invoices.spec.ts
- frontend/tests/settlement.test.ts

## Bổ sung thông tin khách trên hóa đơn lưu trú

- Đã hoàn thành phần đọc họ tên và số điện thoại cho ADMIN, RECEPTIONIST trên danh sách đặt phòng, hóa đơn, chi tiết và bản in. Email vẫn do Identity cung cấp riêng cho ADMIN.
- GET /api/bookings/guest-contacts?ids=... nhận tối đa 50 UUID đặt phòng. Booking tự xác định mã tài khoản và gọi POST /internal/guests/contacts bằng GuestClient. Chặn CUSTOMER, từ chối hồ sơ sai ID, phân biệt hồ sơ trống và lỗi dịch vụ. Dashboard giữ nguyên API chỉ lấy tên.
- Dùng hồ sơ hiện tại từ Guest, kể cả khi mở lại hóa đơn cũ. Hệ thống chưa lưu bản sao họ tên và điện thoại tại thời điểm đặt. Không thay đổi schema, Billing, Gateway, thanh toán, tunnel hoặc dữ liệu thật.
- Backend thay đổi GuestController, GuestService, GuestServiceImpl, GuestClient, BookingRepository và thêm BookingGuestController, GuestContact. Test ở GuestNameTest, BookingPaymentFlowTest, BookingGuestApiTest.
- Frontend thay đổi session.ts, bookingService.ts, guestService.ts, InvoiceFields.tsx, InvoicePage.tsx, InvoicesPage.tsx, admin-invoices.css, locales vi/en, invoices.spec.ts và thêm useInvoiceGuests.ts. Cập nhật docs/admin-billing.md.
- JDK 21 Gradle offline test và build Guest 2/2, Booking 26/26. npm build, lint thành công, Vitest 53/53. Chrome PLAYWRIGHT_DIST=1 chạy invoices.spec.ts và analytics.spec.ts đạt 16/16 với API giả. Ảnh mẫu frontend/test-results/guest-invoice-sample.png.
- Chờ xác minh môi trường local sau khi người dùng restart GuestApplication rồi BookingApplication trong IntelliJ. Mở /admin/invoices, chọn Chi tiết và Làm mới. Không cần restart Billing hoặc thay đổi webhook.


## Đặt phòng, tiền cọc và lịch sử hóa đơn của khách

- Mỗi đơn nằm trong một thẻ ở /bookings. Chỉ đơn PENDING hiển thị thao tác cọc. Khi payOS đã xác nhận cọc nhưng Booking chưa chuyển trạng thái, thẻ hiển thị thông báo ngắn và tiếp tục cập nhật, không mời thanh toán lại. Đơn đã xác nhận hiển thị tổng hóa đơn gồm dịch vụ, trạng thái tiền và nút Xem hóa đơn.
- CUSTOMER có thể mở Tài khoản → Lịch sử hóa đơn tại /bookings/invoices, lọc theo trạng thái đặt phòng, mở từng hóa đơn hoặc in ở /bookings/{id}. Danh sách dùng các đơn của tài khoản đã qua PENDING, phân biệt hóa đơn hủy, cần đối soát, dữ liệu chưa đồng bộ và thiếu số dư. Hóa đơn cũ thiếu phân bổ không được tự suy ra số cọc hoặc số dư.
- Dùng lại GET /api/bookings, GET /api/bookings/{id} và GET /api/invoices/booking/{id}. Billing kiểm tra quyền sở hữu bằng JWT. Frontend kiểm tra mã khách và mã đơn, dùng số tiền từ Billing và không cho khách đọc sổ giao dịch nội bộ. BookingResponse bổ sung room_number, room_type đã lưu khi đặt. Nếu thiếu dùng mã phòng. Không cần migration, không sửa Gateway hay quy trình thu tiền.
- Admin phân biệt lỗi 404 của API liên hệ với hồ sơ trống và lỗi tải dữ liệu. Booking và Guest chạy từ 21h13 trong khi mã API hồ sơ đã biên dịch lúc 21h54. Cần người dùng restart GuestApplication rồi BookingApplication trong IntelliJ và bấm Làm mới ở /admin/invoices. Tên, điện thoại lấy từ hồ sơ Guest hiện tại theo mã khách, kể cả với đơn cũ. Chưa xác minh bằng tài khoản thật.
- Backend chỉnh BookingResponse.java, BookingPaymentFlowTest.java và DepositTest.java. Gradle offline JDK 21 test và build thành công cho Billing 30/30, Booking 26/26, Guest 2/2.
- Frontend chỉnh App.tsx, utils/authRoutes.ts, pages/customer/{AccountPage,BookingPage,DepositPanel,StayInvoice}.tsx, styles/bookings.css, services/booking/{bookingService,invoice}.ts, services/admin/invoiceService.ts, hooks/admin/useInvoiceGuests.ts, components/admin/invoices/InvoiceFields.tsx, i18n/locales/{vi,en}.json và tests/e2e/{auth,customerInvoices,invoices}.spec.ts.
- npm run build và lint thành công, Vite có cảnh báo kích thước gói. Vitest 53/53. Playwright Chrome với PLAYWRIGHT_DIST=1 đạt 56/56 trong 6 nhóm customerInvoices, auth, invoices, analytics, admin, public. Lần đầu bộ mở rộng có một lần đo chiều rộng trước khi AdminLayout đổi bố cục. Sau khi chờ bố cục bằng expect.poll, chạy riêng bài kiểm tra danh sách hóa đơn trên mobile thêm 3/3 lần thành công.
- Đã xem ảnh từ dữ liệu giả trong frontend/test-results gồm bookings-customer.png, bookings-375.png, customer-invoices.png, customer-invoice-375.png và customer-deposit-confirming.png. Chưa thử trên dữ liệu thật. Không khởi động lại dịch vụ và không thực hiện giao dịch payOS.

## Phiên lễ tân sau payOS và điều chỉnh dịch vụ

- Mở trang thu cuối kỳ trong chính tab có sessionStorage của lễ tân. Giữ nguyên cơ chế đăng nhập và xoay refresh token. InvoicePage loại bỏ tham số trả về, tải lại hóa đơn khi khôi phục từ bộ nhớ của trình duyệt và tự đọc Billing khi còn chờ webhook. Không lấy trạng thái trên URL để xác nhận tiền.
- Đã chỉnh Settlement.tsx, settlement.ts, InvoicePage.tsx và invoices.spec.ts. Bộ kiểm thử dùng chuyển hướng payOS giả.

- Kiểm thử Chrome bằng payOS giả đã qua tình huống quay về đúng tab khi webhook đến muộn. Trạng thái trên URL không mở khóa Trả phòng.
- Billing dùng Flyway V9__charge_quantities.sql. Giá cũ giữ nguyên, quantity mặc định 1. charge_changes ghi nhân viên, số lượng trước/sau và mã yêu cầu. Không xóa dòng ở số lượng 0. POST items nhận thêm quantity, cộng gộp cùng tên và đơn giá. PUT /api/invoices/booking/{id}/items/{itemId} kiểm tra expectedQuantity và quantity, tính lại phí trong khóa hóa đơn. Cả hai yêu cầu có Idempotency-Key. Chặn sửa khi chờ QR, đối soát, chốt trả phòng hoặc khi giảm tạo khoản thu thừa.
- Các tệp Billing đã sửa gồm BillingController, BillingService, BillingServiceImpl, Charge, ChargeRequest, ChargeResponse, ChargeRepository, DepositTest và InvoiceAnalyticsTest. Thêm ChargeQuantityRequest, ChargeChange, ChargeChangeRepository và migration V9. JDK 21 Gradle offline build và test Billing thành công 32/32 trên H2. Chưa chạy migration trên PostgreSQL thật.

- Bổ sung ChargeApiTest, FinalPaymentRaceTest. Billing đạt 35/35 với API, mục phí cũ, đơn giá nguyên, kiểm tra quyền và hai yêu cầu đồng thời thay đổi cùng số lượng. Yêu cầu thứ hai dùng số lượng cũ nhận 409.
- Hoàn thành chọn nhanh sáu dịch vụ, giữ nhập tự do, đơn giá gợi ý có thể sửa. Hóa đơn lễ tân có nút tăng giảm và xác nhận bỏ dòng. Bản in và trang khách hiển thị số lượng, đơn giá và thành tiền. Đã kiểm tra bản máy tính và điện thoại 375 px bằng dữ liệu giả. Ảnh lưu trong frontend/test-results/service-picker.png, service-picker-mobile.png, service-list.png và service-list-mobile.png.
- Thêm ChargeControls.tsx và useInvoiceQuantity.ts. Chỉnh InvoiceActionModal.tsx, InvoicePage.tsx, StayInvoice.tsx, admin-invoices.css, services/booking/invoice.ts, services/admin/invoiceService.ts, services/auth/session.ts, locales vi/en, invoices.spec.ts và customerInvoices.spec.ts. Cập nhật docs/admin-billing.md. Khi hóa đơn còn QR, lúc vào trang ứng dụng hỏi Billing về trạng thái link một lần. Nếu vẫn chờ, ứng dụng tự tải lại hóa đơn mỗi 6 giây trong tối đa khoảng 15 phút.
- Kết quả cuối ngày 27/12/2026 cho lần cập nhật này gồm build Billing và 35/35 test, npm run build (Vite cảnh báo kích thước gói), lint, 53/53 Vitest và 59/59 Playwright trên Chrome với PLAYWRIGHT_DIST=1. Đã kiểm tra cả chuyển hướng sau thanh toán và hủy, xác nhận webhook đến trễ, cộng giảm, bỏ dòng, số lượng trên hóa đơn khách và in.
- Còn kiểm tra thực tế sau khi người dùng restart BillingApplication trong IntelliJ bằng cấu hình sẵn có lúc không có giao dịch đang xử lý, rồi tải lại tab lễ tân. Chưa chạy migration trên PostgreSQL của người dùng hoặc giao dịch payOS thật. Không thay đổi webhook, khóa, port, tunnel và tiến trình dịch vụ.

### Bỏ dòng dịch vụ trên hóa đơn lưu trú

- Ngày 27/12/2026, bổ sung nút Xóa tại từng dòng dịch vụ cho ADMIN và RECEPTIONIST, kể cả khi có nhiều đơn vị. Khi số lượng bằng 1, dấu trừ cũng mở hộp xác nhận ở giữa màn hình. Bấm Bỏ dịch vụ gửi số lượng 0 qua API hiện tại. Hủy không gửi yêu cầu. Bản in ẩn các nút này.
- Giữ kiểm tra số dư, trạng thái QR và chốt hóa đơn. Nêu lý do khi chưa có số dư hoặc xóa sẽ khiến số đã thu vượt tổng mới. Không sửa Backend, migration hoặc dữ liệu thật.
- Các tệp liên quan gồm ChargeControls.tsx, InvoicePage.tsx, admin-invoices.css, locales vi/en, invoices.spec.ts, docs/admin-billing.md. Ảnh mẫu trong frontend/test-results gồm invoice-remove.png, invoice-remove-375.png và invoice-remove-dialog.png.
- Build, lint thành công. Vitest 53/53 và Playwright Chromium 18/18 cho invoices.spec.ts và customerInvoices.spec.ts trên API giả. Đã thử xóa đúng một chai nước, tải lại, xác nhận bằng dấu trừ, hủy bỏ thao tác xóa nhiều đơn vị và bảo vệ khoản đã thu. Chỉ cần tải lại giao diện nếu đang dùng Billing V9.

### Xác nhận thu tiền mặt trong cùng cửa sổ thanh toán

- Ngày 27/12/2026, tái hiện được lỗi nút Đã nhận tiền trong Popconfirm nằm ngoài màn hình sau khi bấm Ghi nhận tiền mặt. Playwright trước đây có thể tự cuộn đến nút, nên thao tác click thành công chưa bảo đảm người dùng nhìn thấy nút.
- Settlement.tsx dùng bước xác nhận ở chính giữa cửa sổ hiện tại. Hiển thị khách đưa, tiền thừa và thực thu. Chỉ gửi số tiền đã xác nhận khi nhân viên bấm Đã nhận tiền. Chặn bấm lặp, giữ Idempotency-Key và kiểm tra trạng thái nếu mất phản hồi. Có nút Về hóa đơn khi đã thu đủ.
- Chỉnh admin-invoices.css, invoices.spec.ts và docs/admin-billing.md. Đã kiểm tra trực quan trên bản build với API giả ở 1280 × 720 và 375 × 680. Ảnh trong frontend/test-results gồm confirm-cash.png, confirm-cash-mobile.png, cash-complete.png. Không sửa backend, không thay đổi dữ liệu tài chính hoặc tiến trình đang chạy.
- Kết quả chạy lại gồm Gradle Billing offline build và 35/35 test, npm build và lint thành công, Vitest 53/53, Playwright 21/21 cho invoices.spec.ts và customerInvoices.spec.ts. Các bài kiểm tra xác nhận bao gồm vị trí nút trong vùng nhìn thấy, tiền thiếu, tiền vừa đủ, tiền thừa, quay lại, bấm lặp và lỗi mất phản hồi. Chưa sử dụng giao dịch thật. Chỉ cần tải lại giao diện.
