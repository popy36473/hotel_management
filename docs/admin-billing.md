# Quản lý hóa đơn lưu trú, công nợ và đối soát

## Kiểm tra trên trình duyệt

1. Dùng Docker Compose trên máy thử nghiệm. Frontend được build bằng Node.js và phục vụ qua Nginx. Xem [luồng ghi nợ và bộ API 3.10](debt-api.md).
2. Đăng nhập ADMIN, mở **Quản lý hóa đơn** (`/admin/invoices`). Tìm theo mã đặt phòng hoặc mã khách, lọc trạng thái rồi chuyển trang. Có thể vào **Đặt phòng** (`/admin/bookings`) và chọn **Xem hóa đơn**.
3. Đối chiếu tiền phòng, dịch vụ, cọc và số dư tại `/admin/invoices/{bookingId}` với dữ liệu GET trong Network. Chọn **In hóa đơn** để xem bản in. Khi dữ liệu giữa hai service chưa khớp, đợi hệ thống tải lại rồi chọn **Làm mới** nếu cần.
4. Trên đơn thật chỉ kiểm tra ở chế độ đọc. Dùng bộ Playwright cô lập bên dưới để kiểm tra thêm phí, nhận và trả phòng. Trả phòng thông thường yêu cầu thanh toán đủ. Chỉ ADMIN có thể xác nhận trả phòng kèm ghi nợ.

## API qua Gateway

| API | Cách dùng |
|---|---|
| `GET /api/bookings` và `GET /api/bookings/{id}` | Lấy danh sách và chi tiết theo JWT. Dùng đơn giá tại lúc đặt phòng. |
| `GET /api/invoices/booking/{id}` | Lấy hóa đơn, từng phí dịch vụ, tổng tiền và thông tin cọc trong cùng giao dịch đọc. Khóa chính của hóa đơn là `booking_id`. |
| `GET /api/rooms/{id}` và `GET /api/users/{id}` | Lấy số phòng và email tài khoản khách. Chỉ ADMIN đọc được email qua Identity. |
| `GET /api/bookings/guest-contacts?ids={bookingId1},{bookingId2}` | Bổ sung sau 3.9. ADMIN và RECEPTIONIST xem tên và điện thoại theo tối đa 50 mã đặt phòng mỗi lần. Booking lấy mã khách từ các đơn rồi gọi Guest qua API nội bộ. |
| `GET /api/payments/bookings/{id}` | Dự phòng khi phiên bản Billing cũ chưa gửi trường `deposit_paid`. Không suy ra số dư nếu thiếu. |
| `POST /api/invoices/booking/{id}/items` | Nhập `label` (1–120 ký tự), đơn giá `amount` nguyên 1–100.000.000 đồng và `quantity` nguyên 1–999 (mặc định 1). Cùng tên và đơn giá sẽ cộng số lượng. |
| `PUT /api/invoices/booking/{id}/items/{itemId}` | Gửi `expectedQuantity` đang hiển thị và số lượng mới `quantity` từ 0–999. Trả 409 nếu số lượng đã thay đổi. Số lượng 0 bỏ dòng khỏi hóa đơn và giữ lịch sử. |
| `POST /api/bookings/{id}/check-in` | Đơn `CONFIRMED` trong ngày đến, phòng ACTIVE và không còn khách lưu trú. |
| `POST /api/bookings/{id}/check-out` | Đơn `CHECKED_IN`, đã thu đủ. Billing khóa hóa đơn và tất toán khi nhận `booking.checked-out`. Gửi lại cho đơn `CHECKED_OUT` trả thành công, không tạo lượt dọn mới. |

Nếu hóa đơn đã khóa nhưng chưa trả phòng xong, kiểm tra [quy trình phục hồi 3.12](phase-3.12.md). Không thu tiền lần nữa.

## Số dư và đối soát

Billing cộng tiền phòng và các dịch vụ. Chỉ cọc có `deposit_status = PAID` được ghi vào `deposit_paid`. Billing khấu trừ một lần và trả `balance_due` cùng `overpayment`. Không tính lại cọc theo phần trăm khi giá trị đặt phòng thay đổi. Nếu số dư chưa xác định, giao diện hiển thị dấu gạch ngang. Hóa đơn cũ `PAID` không có lịch sử phân bổ tiền nên không tự suy ra số dư.

Sau khi trả phòng, Billing có thể trả `BALANCE_DUE`, `SETTLED` hoặc `REFUND_PENDING`. Hóa đơn đã hủy hoặc chờ hoàn tiền không có số phải thu thêm. Khoản cọc `REVIEW` cần đối soát riêng. Việc mở trang, in hóa đơn và chuyển hướng trình duyệt đều không ghi nhận thanh toán.

### Ghi nhận dịch vụ

Trong **Thêm dịch vụ**, chọn một trong sáu gợi ý hoặc tự nhập dịch vụ. Các mức giá mẫu trong ChargeControls.tsx cần được kiểm tra theo bảng giá thực tế. Nếu cùng tên đã có trên hóa đơn, giao diện ưu tiên đơn giá của dòng đó. Kiểm tra thành tiền trước khi xác nhận. Nút + và − trên từng dòng điều chỉnh số lượng. Để bỏ toàn bộ một dịch vụ, bấm **Xóa** cạnh số lượng. Khi chỉ còn 1, nút − cũng mở hộp xác nhận. Kiểm tra tên dịch vụ và số tiền giảm, rồi chọn **Bỏ dịch vụ**. Chọn **Hủy** để giữ nguyên hóa đơn. Nếu số dư chưa rõ hoặc thao tác sẽ khiến tổng tiền thấp hơn số đã thu, hệ thống khóa nút Xóa và hiển thị lý do.

Khi ghi phí, ADMIN và RECEPTIONIST gửi header `Idempotency-Key` riêng cho từng thao tác. Nếu gửi lại đúng thao tác thì dùng lại khóa. Sau khi mất phản hồi, tải lại hóa đơn trước khi thao tác tiếp. Khi xem hóa đơn, mỗi dòng có `unit_price` là đơn giá, `quantity` là số lượng và `amount` là thành tiền. Billing giữ khóa hóa đơn trong lúc sửa, chặn giảm phí nếu tổng mới thấp hơn tiền đã thu. Tạm khóa điều chỉnh khi đang chờ QR, đối soát hoặc chốt trả phòng. Flyway V9 gán số lượng 1 cho dòng cũ, giữ nguyên các giá trị đã ghi.

### Thu tiền mặt khi khách trả phòng

1. Trên hóa đơn khách đã nhận phòng, chọn **Thanh toán → Tiền mặt**, nhập số tiền khách đưa theo đồng.
2. Bấm **Ghi nhận tiền mặt** để chuyển sang bước xác nhận ngay trong cửa sổ hiện tại. Chưa có yêu cầu thu tiền ở bước này.
3. Kiểm tra số khách đưa, tiền thừa và thực thu. Bấm **Quay lại** nếu cần sửa. Khi đã nhận tiền, chọn **Đã nhận tiền** một lần.
4. Khi Billing xác nhận đã thanh toán đủ, bấm **Về hóa đơn** và kiểm tra điều kiện **Trả phòng**. Nếu mất phản hồi, bấm **Kiểm tra lại trạng thái** và xem **Lịch sử giao dịch** trước khi thu thêm bất kỳ khoản nào.

### Quay về từ payOS

Nút mở payOS dùng chính tab lễ tân để giữ phiên theo tab. Dùng cùng giao thức, tên máy và cổng với địa chỉ trả về do Billing cấu hình. Với cấu hình mặc định, mở ứng dụng từ `http://localhost:5173`. Khách có thể quét QR bằng điện thoại trong khi lễ tân giữ hóa đơn đang mở. Phiên lễ tân không chuyển sang thiết bị khách.

Khi mở lại hóa đơn còn chờ thanh toán, giao diện yêu cầu Billing kiểm tra trạng thái liên kết. Nếu có tiền, chỉ webhook đã xác minh mới ghi nhận khoản thu. Nếu liên kết đã hủy và payOS xác nhận chưa thu tiền, Billing mở lại các thao tác phù hợp. Các tham số chuyển hướng không dùng để tính số dư.

Danh sách đặt phòng, hóa đơn, chi tiết và bản in hiển thị hồ sơ khách hiện tại. Nếu khách chỉnh sửa thông tin sau khi đặt, bản in lại cũng sẽ dùng hồ sơ mới. Khi Guest tạm lỗi, hóa đơn vẫn hiện mã khách và số tiền. Chọn **Làm mới** để thử lại. Thông tin liên hệ chỉ được tra cho các đơn trên trang đang xem, kể cả khi lọc trạng thái hóa đơn.

## Kiểm thử cô lập trong PowerShell

Từ thư mục gốc với Java 21, chạy `.\gradlew.bat :billing-service:test :booking-service:test :api-gateway:test`. Trong thư mục `frontend`, dùng các lệnh sau để kiểm tra giao diện mà không gửi yêu cầu tới payOS hay sửa booking thật.

```powershell
npm run build
npm run lint
npm test
$env:PLAYWRIGHT_DIST = '1'
npm run test:e2e -- invoices.spec.ts
```

## Các tệp triển khai

| Phạm vi | Tạo mới | Chỉnh sửa |
|---|---|---|
| Trang và điều hướng trong `frontend/src` | `pages/admin/InvoicesPage.tsx`, `pages/admin/InvoicePage.tsx` | `App.tsx`, `components/admin/AdminHeader.tsx`, `components/admin/AdminSidebar.tsx`, `utils/authRoutes.ts` |
| Giao diện trong `frontend/src` | `components/admin/invoices/InvoiceFields.tsx`, `components/admin/invoices/InvoiceActionModal.tsx`, `styles/admin-invoices.css` | `i18n/locales/vi.json`, `i18n/locales/en.json` |
| Client trong `frontend/src/services` | `admin/invoiceService.ts` | `api/json.ts`, `auth/session.ts`, `booking/bookingService.ts` |
| Billing trong `billing-service/src/main/java/vn/hotel/billing` | — | `dto/response/InvoiceResponse.java`, `mapper/InvoiceMapper.java`, `service/impl/BillingServiceImpl.java` |
| Kiểm thử | `frontend/tests/e2e/invoices.spec.ts` | `frontend/tests/e2e/auth.spec.ts`, `billing-service/src/test/java/vn/hotel/billing/DepositTest.java` |
| Tài liệu | `docs/admin-billing.md` | — |
