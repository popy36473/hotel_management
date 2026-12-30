# Giám sát Hotel Management

Dùng cấu hình này để dựng trên **máy Linux mới** có Docker Compose và đã chạy ứng dụng từ thư mục gốc. Trên VPS đã có hms-prometheus và hms-grafana thì giữ nguyên các container, volume và dashboard hiện tại. Các file dưới đây là cấu hình tái dựng theo thông số đã biết. Không sao chép chúng đè lên ~/monitoring.

## Khởi động trên máy mới

Chạy từ thư mục gốc, giữ cả thư mục docs/monitoring để Compose gắn file cảnh báo. Node Exporter đọc hệ thống file của host qua mount chỉ đọc, chỉ triển khai trên host thuộc quyền quản lý của bạn.

```bash
cd monitoring
cp -n .env.example .env
nano .env
docker compose config --quiet
docker compose up -d
docker compose exec -T prometheus promtool check config /etc/prometheus/prometheus.yml
docker compose ps
```

Điền GRAFANA_ADMIN_PASSWORD trước lần chạy đầu. Tài khoản Grafana là admin. Mật khẩu nằm trong .env được Git bỏ qua. Prometheus lưu dữ liệu tối đa 7 ngày hoặc 3 GB. Các volume tồn tại sau khi dừng container.

## Kiểm tra và xem dashboard

Trên máy cá nhân, thay USER và HOST bằng tài khoản và địa chỉ VPS rồi giữ phiên SSH mở.

```powershell
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:3000:127.0.0.1:3000 -L 127.0.0.1:9090:127.0.0.1:9090 USER@HOST
```

Mở [Grafana](http://127.0.0.1:3000/dashboard/import), chọn nguồn prometheus đã được cấu hình tự động. Import các dashboard sau nếu chưa có.

- [Sức khỏe 9 dịch vụ](grafana/hotel-health.json) hiển thị kết quả kiểm tra HTTP bằng Blackbox.
- [Chi tiết dịch vụ](../docs/monitoring/hotel-service.json) hiển thị JVM, HTTP và trạng thái thu thập từng dịch vụ.
- Node Exporter Full, mã Grafana 1860, theo dõi VPS. Chọn job node-exporter.

Trong [Prometheus](http://127.0.0.1:9090), kiểm tra các truy vấn sau khi đợi hai chu kỳ thu thập.

| Truy vấn | Khi hệ thống khỏe |
| --- | --- |
| `sum(up{job="hotel-spring"})` | 9 |
| `sum(probe_success{job="hotel-services"})` | 9 |
| `up{job="node-exporter"}` | 1 |

[Hai quy tắc cảnh báo](../docs/monitoring/hotel-75.yml) sử dụng ngưỡng 2 phút. Chạy lệnh sau trong monitoring để kiểm tra bằng dữ liệu mô phỏng, không dừng dịch vụ thật.

```bash
docker run --rm --network none --entrypoint /bin/promtool -v "$PWD/../docs/monitoring:/checks:ro" -w /checks prom/prometheus:v3.17.0 test rules alerts-test.yml
```

Script install.py trong docs/monitoring dành cho cấu trúc VPS cũ. Không chạy script đó cho bản cài mới. CI kiểm tra cấu hình khi thư mục này thay đổi. CD ứng dụng không triển khai lại dashboard.
