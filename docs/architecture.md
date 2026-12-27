# Luồng đặt phòng trong mã nguồn

## Thành phần

```mermaid
flowchart TD
    Client --> Gateway
    Gateway -. discovery .-> Eureka
    Gateway --> Identity
    Gateway --> Hotel
    Gateway --> Booking
    Gateway --> Billing
    Billing -->|Tạo và hủy link| payOS
    payOS -->|Webhook đã ký| Gateway
    Gateway --> Availability
    Booking -->|Feign| Guest
    Booking -->|Feign| Hotel
    Booking -->|giữ, chốt, trả| Availability
    Availability -->|danh mục| Hotel
    Hotel <-->|kiểm tra trước khi xóa| Kafka
    Availability <-->|kiểm tra giữ phòng| Kafka
    Booking <--> Kafka
    Billing <--> Kafka
    Identity --> Kafka
    Kafka --> Guest
    Kafka --> Notification
```

Sơ đồ rút gọn các tuyến GET và các đường đăng ký Eureka. Mọi API người dùng đi qua Gateway. Mỗi ứng dụng kiểm tra JWT tại chỗ bằng bộ khóa công khai của Identity. API nội bộ do Feign gọi kèm X-Internal, không được định tuyến qua Gateway.

## Giao dịch đặt phòng

```mermaid
sequenceDiagram
    participant B as Booking
    participant H as Hotel
    participant A as Availability
    participant K as Kafka
    participant P as Billing
    participant Y as payOS
    participant N as Notification
    B->>H: Đọc giá phòng đang hoạt động
    B->>A: PUT /internal/holds/{id}
    A->>H: Kiểm tra trạng thái khi tạo lượt giữ
    A-->>B: Đã giữ hoặc HTTP 409
    opt Giữ thành công
        B->>H: Kiểm tra lại sau khi giữ
        B->>K: booking.created (nếu phòng còn hoạt động)
        K->>P: Tạo hóa đơn và khoản cọc có thời hạn
        P->>Y: Tạo link khi chủ đơn yêu cầu thanh toán
        Y-->>P: Webhook qua Gateway
        P->>P: Xác minh chữ ký, mã, link, số tiền và trạng thái
        alt Thanh toán thành công và giữ phòng còn hạn
            P->>K: payment.succeeded
            K->>B: Kết quả
            B->>A: POST /internal/holds/{id}/confirm
            B->>K: booking.confirmed
            K->>N: Ghi thông báo
        else Thanh toán thất bại
            P->>K: payment.failed
            K->>B: Kết quả
            B->>A: DELETE /internal/holds/{id}
            B->>K: booking.cancelled
            K->>N: Ghi thông báo
        end
    end
```

Nếu webhook đến sau khi giữ phòng hết hạn, Billing đánh dấu khoản cọc cần đối soát. Nếu kết quả đến Booking quá trễ, Booking từ chối xác nhận và phát booking.cancelled. Billing điều chỉnh hóa đơn theo phiên bản sự kiện. Trong mỗi database, bản ghi outbox nằm cùng transaction với thay đổi nghiệp vụ. Khi broker xác nhận, hàng tương ứng được xóa. Inbox lưu eventId của sự kiện đã xử lý. Xem [chính sách và trạng thái cọc](payos.md).

## Quy tắc dữ liệu và cách kiểm chứng

| Rủi ro | Quy tắc | Cách kiểm tra |
|---|---|---|
| Đặt trùng | Khóa chính nights(room_id, stay_date) | Hai POST song song ở smoke.py |
| Mất phòng cũ khi sửa ngày | Xóa và thêm lại các đêm trong cùng transaction tại Availability | Đặt một phòng hai khoảng rời nhau, sửa khoảng đầu lấn sang khoảng sau và kiểm tra 409 |
| Tính sai giá | Lưu giá nguyên VND mỗi đêm, loại trừ ngày trả | StayTest và smoke.py |
| Gửi lại yêu cầu | Khóa duy nhất theo customer và request_key | Gửi lại cùng Idempotency-Key |
| Đọc hóa đơn người khác | So sánh customer với subject của JWT hoặc quyền nhân viên | Đăng nhập tài khoản thứ hai, truy vấn hóa đơn và kiểm tra 403 |
| Thu hồi refresh token | Băm và khóa hàng khi đổi token | Dùng lại token cũ, kiểm tra 401 |

Các tình huống có hướng dẫn thủ công là ca kiểm thử đề xuất. Kết quả chạy tự động nằm trong verification.txt.
