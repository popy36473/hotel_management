# Truy vết lỗi HTTP bằng Grafana và Kibana

Gateway cấp một UUID cho mỗi request /api/, ghi đè ID do client gửi và trả về đúng một header X-Correlation-ID. Các service nhận UUID trong request HTTP và chuyển tiếp qua OpenFeign khi gọi API nội bộ đồng bộ. Nếu gọi trực tiếp service và thiếu UUID hợp lệ, service tự tạo mã mới.

Mỗi lần xử lý, Gateway và service ghi log truy cập với cùng correlationId, phương thức, tên route hoặc mẫu đường dẫn, mã HTTP và thời gian xử lý. Gateway đo đến khi chuẩn bị gửi phản hồi. Các dòng HTTP 4xx có mức WARN, 5xx có mức ERROR. Bộ lọc bỏ qua /actuator để các lần thu thập metrics không làm đầy log. Không dùng ID để xác thực hoặc cấp quyền. Phạm vi là HTTP đồng bộ, chưa nối tiếp qua Kafka, tác vụ nền hoặc các callback độc lập. ID không phải event_id của một dòng log.

## 1. Tạo tình huống lỗi và kiểm tra phục hồi

Đợi CD thành công, xác nhận Fluent Bit đang nhận dữ liệu từ nguồn docker-forward. Trên Windows PowerShell chạy đoạn sau. Nhập địa chỉ HTTPS của website, không kèm /api. Đoạn thử chỉ đọc danh sách phòng, không thay dữ liệu hay gọi thanh toán.

```powershell
$site = (Read-Host 'URL website HTTPS').TrimEnd('/')
foreach ($size in 1, 0, 1) {
    Write-Host "size=$size"
    curl.exe --max-time 15 -sS -D - -o NUL "$site/api/rooms?page=0&size=$size" |
        Select-String '^(HTTP/|X-Correlation-ID:)'
    if ($LASTEXITCODE -ne 0) { break }
}
```

Kỳ vọng lần lượt HTTP 200, 400 và 200 với ba mã khác nhau. Ghi lại thời điểm và ID của lần 400. Nếu chưa thấy 400, kiểm tra phản hồi thực trước khi kết luận. Không nhập mã truy cập hoặc token vào Kibana.

## 2. Đối chiếu metrics

Sau ít nhất hai lần scrape, mở dashboard **Hotel Management · Chi tiết dịch vụ**. Chọn hotel-service, khoảng thời gian 15 phút và xem tỷ lệ 4xx, 5xx cùng trạng thái health. Nếu chuỗi 400 mới xuất hiện lần đầu, Prometheus có thể chưa ghi nhận mức tăng trước mẫu đầu tiên. Khi cần, chạy lại đoạn thử sau một chu kỳ scrape 30 giây. Trong Grafana Explore hoặc Prometheus có thể kiểm tra số lần trả 400 trong 5 phút gần nhất.

```promql
sum(increase(http_server_requests_seconds_count{job="hotel-spring",service="hotel-service",uri="/api/rooms",status="400"}[5m]))
```

Chỉ số là ước lượng theo cửa sổ thời gian. Đối chiếu từng request trong Kibana. Nếu thiếu RAM để mở đồng thời hai giao diện, chụp biểu đồ Grafana trước khi mở Kibana.

## 3. Tìm nguyên nhân trong Discover

Mở Kibana Discover, chọn cùng khoảng thời gian. Thay UUID bên dưới bằng mã của lần 400 trong trình soạn thảo ES|QL.

```esql
FROM hotel-logs-*
| WHERE correlation_id == "UUID" AND source == "docker-forward"
| KEEP @timestamp, service, level, correlation_id, message
| SORT @timestamp ASC
```

Khi dùng thanh KQL, chọn Hotel Logs rồi lọc bằng `correlation_id: "UUID" and level: "WARN"`. Kỳ vọng hai dịch vụ api-gateway và hotel-service cùng ghi status=400. Nếu chỉ có Gateway, kiểm tra định tuyến, xác thực và tình trạng thu log trước khi kết luận.

Đối chiếu với [ràng buộc size tối thiểu bằng 1](../hotel-service/src/main/java/vn/hotel/hotel/dto/request/RoomSearchFilter.java) và request đã gửi. Nếu lần 400 đến được Hotel, health vẫn UP và lần sửa size=1 trả 200, có thể kết luận lỗi kiểm tra đầu vào của tình huống thử. Log truy cập không lưu query nên phải dùng cả thông tin từ phía người gọi để xác định tham số sai.

Lưu minh chứng thật gồm ba phản hồi, biểu đồ 4xx và hai dòng log cùng ID. Dùng ID của lần cuối để đối chiếu status=200 sau khi sửa.
