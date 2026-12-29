# 7.5 · Giám sát 9 ứng dụng Hotel Management

Dashboard tổng quan **Sức khỏe 9 dịch vụ** đọc kết quả kiểm tra HTTP của Blackbox. **Node Exporter Full** theo dõi tài nguyên VPS. Dashboard **Chi tiết dịch vụ** trong thư mục này dùng thêm số liệu Spring Boot của từng ứng dụng.

## 1. Triển khai ứng dụng

Commit và push các thay đổi lên main theo quy trình của dự án. Đợi cả CI và CD của đúng commit thành công. Khi đổi build.gradle, CI phải tạo lại 9 image Java. Các lần chỉ sửa docs/monitoring không yêu cầu tạo lại image.

Các ứng dụng mở GET /actuator/prometheus cho container có thể kết nối đến cổng ứng dụng trong mạng Docker. Không cần mở cổng mới trên VPS. Giữ nguyên quy tắc Nginx hiện tại, không chuyển tiếp /actuator ra Internet.

## 2. Cập nhật Prometheus

Dùng PowerShell trên Windows tại thư mục gốc của dự án. Nhập đích SSH đang dùng, theo dạng minh@IP.

```powershell
$vps = Read-Host 'Dia chi SSH cua VPS'
scp -r .\docs\monitoring "${vps}:~/hotel-stack/"
if ($LASTEXITCODE -eq 0) {
    ssh $vps "python3 ~/hotel-stack/monitoring/install.py"
}
```

CD của ứng dụng chỉ gửi Compose triển khai nên lần đầu cần chép thư mục này riêng. Chạy lại lệnh trên khi sửa cấu hình monitoring. Script dùng Python 3 và Docker có sẵn trên VPS.

- Script đọc ~/monitoring/docker-compose.yml và ~/monitoring/prometheus/prometheus.yml theo bố cục hiện có. Prometheus cần dùng danh sách volumes và networks dạng nhiều dòng. Giữ nguyên mạng backend trỏ đến hotel-stack_backend.
- Script kiểm tra cả 9 endpoint từ hms-api-gateway, kiểm tra Compose, dùng promtool của image hiện tại để kiểm tra cấu hình và chạy thử cảnh báo trên dữ liệu mô phỏng. Nếu một bước này lỗi, cấu hình đang dùng vẫn giữ nguyên.
- Script sao lưu các file trước khi cập nhật, kết nối Prometheus với mạng backend, giữ các job cũ và chỉ tạo lại container Prometheus. Có thể gián đoạn thu thập trong lúc khởi động. Nếu Prometheus không sẵn sàng, script khôi phục các file cũ rồi khởi động lại.
- Khi thấy **Đã thu được metrics JVM của đủ 9/9 dịch vụ**, chuyển sang bước 3. Nếu chưa đủ, kiểm tra /targets. Script không tự gỡ cấu hình chỉ vì một ứng dụng đang khởi động chậm.

## 3. Xem dashboard và kiểm tra

Nếu đường hầm Grafana cũ vẫn chạy, tiếp tục dùng đường hầm đó. Để xem thêm trang Prometheus, mở PowerShell trên Windows, chạy lệnh sau trong cửa sổ còn biến $vps và giữ cửa sổ mở.

```powershell
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:13000:127.0.0.1:3000 -L 127.0.0.1:19090:127.0.0.1:9090 $vps
```

1. Mở [Grafana](http://127.0.0.1:13000/dashboard/import). Import file **docs/monitoring/hotel-service.json**, chọn nguồn dữ liệu **prometheus** đã kết nối và bấm **Import**. Dashboard có UID riêng.
2. Chọn **hotel-service** ở ô **Dịch vụ**. Mở trang danh sách phòng, đợi ít nhất hai lần thu thập cách nhau 30 giây rồi tải lại danh sách vài lần. Xem lưu lượng, độ trễ trung bình và tỷ lệ 5xx trong cửa sổ 5 phút. Dashboard loại các URI bắt đầu bằng /actuator và /eureka. Nếu không có yêu cầu, độ trễ và tỷ lệ lỗi có thể để trống. Kiểm tra thêm CPU, heap, bộ nhớ ngoài heap và số luồng JVM.
3. Tại [Targets](http://127.0.0.1:19090/targets), kiểm tra nhóm hotel-spring có 9 đích UP. Thử truy vấn sau trong Grafana Explore hoặc ở Prometheus để kiểm tra từng ứng dụng.

```promql
up{job="hotel-spring"}
```

## 4. Minh họa cảnh báo

Mở [Alerts](http://127.0.0.1:19090/alerts). HotelServiceDown báo một kiểm tra health thất bại liên tục 2 phút. HotelMetricsUnavailable báo Prometheus mất kết nối tới một đích scrape liên tục 2 phút. Khi kiểm tra thành công trở lại, cảnh báo sẽ tự hết. Hai quy tắc hiển thị trong Prometheus và được đếm chung trên dashboard. Phần này chưa cấu hình gửi email hoặc tin nhắn.

Để chạy lại demo an toàn trên VPS mà vẫn giữ các dịch vụ phục vụ người dùng, dùng các mẫu giả lập trong alerts-test.yml. Bộ kiểm tra xác nhận trạng thái trước ngưỡng, sau ngưỡng và sau phục hồi. Dữ liệu mô phỏng không đi vào dashboard đang chạy.

```bash
cd ~/hotel-stack/monitoring
docker run --rm --network none --entrypoint /bin/promtool \
  -v "$PWD:/checks:ro" -w /checks \
  "$(docker inspect -f '{{.Image}}' hms-prometheus)" \
  test rules alerts-test.yml
```

Nếu cần quan sát cảnh báo thật, chỉ thử trên môi trường demo riêng khi đã có thời gian bảo trì. Không cần ngắt dịch vụ trên VPS đang phục vụ khách.
