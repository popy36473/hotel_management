# Log tập trung cho 9 dịch vụ Java

Docker gửi stdout và stderr qua giao thức Forward đến Fluent Bit 5.2.2 trên loopback của máy Docker. Tên driver trong Docker là `fluentd`. Không cần chạy thêm Fluentd hay gắn Docker socket vào container. [Bộ lọc Lua](fluent-bit/hotel.lua) chuẩn hóa log ngay trong Fluent Bit. Elasticsearch 9.6.0 nhận dữ liệu qua HTTPS với API key ghi log. Kibana 9.6.0 truy vấn chỉ mục hotel-logs-v1.

## Chuyển VPS đã có Elasticsearch, Kibana và Python Reader

Chỉ dùng phần này cho VPS đã cài Hotel. **Không chạy setup.sh hoặc up toàn bộ stack logging trên VPS đó.** Giữ cấu hình hiện tại trong ~/logging, CA, secret, tài khoản hms_viewer và dữ liệu. Dùng tài khoản triển khai UID 1000. Cần Docker Compose hỗ trợ env_file.required và thay driver khi ghép Compose, đã kiểm tra cấu hình với 2.39.4.

1. Đợi CI và CD của commit này thành công. Thoát phiên Kibana bằng Ctrl+C để dành RAM. Từ thư mục gốc trên Windows, dùng PowerShell để gửi riêng mã cấu hình đã commit. Git archive chỉ lấy các file trong Git, giữ xuống dòng LF và tránh gửi .env.

```powershell
$vps = Read-Host 'USER@HOST'
$archive = Join-Path $env:TEMP 'hotel-forward.tar'
git archive --format=tar -o "$archive" HEAD logging
if ($LASTEXITCODE -eq 0) {
    scp "$archive" "${vps}:~/hotel-forward.tar"
    if ($LASTEXITCODE -eq 0) {
        ssh $vps "mkdir -p ~/hotel-ops && tar -xf ~/hotel-forward.tar -C ~/hotel-ops && bash ~/hotel-ops/logging/migrate.sh prepare"
    }
}
```

2. **prepare** chỉ khởi động hms-forward và gửi một log thử bằng container tạm. Chờ thông báo kiểm tra thành công. Nếu lỗi, không chuyển. Kiểm tra cổng loopback 24224, CA, API key và `docker logs --tail 30 hms-forward`. Không dán khóa hay nội dung file bí mật vào log. Dừng thử nghiệm bằng `docker stop hms-forward` nếu chưa chuyển.
3. **switch** tạo lại 9 container Java theo nhóm, có thể gián đoạn truy cập trong vài phút. Chọn thời gian bảo trì. Giữ SSH kết nối tới khi kết thúc. Không có lệnh thay PostgreSQL, Kafka hoặc xóa volume.

```powershell
ssh $vps "bash ~/hotel-ops/logging/migrate.sh switch"
ssh $vps "bash ~/hotel-ops/logging/migrate.sh status"
```

Script giữ khóa triển khai chung với CD. Nó đặt forward.yml thành ~/hotel-stack/docker-compose.override.yml. CD chỉ ghép file này khi có dấu nhận dạng hms-forward-v1. Sau khi xác nhận 9 container healthy và đủ 9 tên dịch vụ có log mới, script mới tắt hms-log-reader.service và hms-fluent-bit cũ. Trong thời gian chuyển có thể xuất hiện log trùng. Hãy kiểm tra trang web và API phòng sau khi chuyển. Lệnh status kiểm tra đường truyền hiện tại và log dịch vụ trong 24 giờ qua.

Nếu chuyển lỗi, script thử phục hồi tự động. Khi mất SSH, kiểm tra trạng thái trước. Nếu cần quay về json-file, chạy lệnh dưới đây trong thời gian bảo trì. Cần giữ container và script cũ cho tới khi xác nhận bản mới ổn định.

```powershell
ssh $vps "bash ~/hotel-ops/logging/migrate.sh rollback"
```

Kibana hiện hữu vẫn dùng lệnh cũ. Cờ --reader ở đây là tài khoản đọc log trên Kibana, độc lập với dịch vụ Python Reader đã tắt.

```powershell
ssh -o ExitOnForwardFailure=yes -t -L 127.0.0.1:5601:127.0.0.1:5601 $vps "python3 ~/logging/kibana-demo-1088.py start --pause-ui --reader"
```

## Dựng trên máy Ubuntu mới

Chỉ chạy khi chưa có cụm Elasticsearch. Dùng user UID 1000, Docker Compose, Bash, OpenSSL và Python 3. Clone vào thư mục riêng, ví dụ ~/src/hotel. Thư mục ~/logging dành riêng cho trạng thái và khóa ngoài Git. Đảm bảo có đủ RAM và `vm.max_map_count` ít nhất 1048576. Chạy từ gốc repo.

```bash
bash logging/setup.sh
docker compose -f logging/docker-compose.yml ps
docker compose -f docker-compose.yml -f logging/forward.yml up -d --build --wait --wait-timeout 600
```

Tiếp tục dùng cả hai cờ -f khi triển khai ứng dụng trên máy mới. Nếu dùng CD tự động của dự án, sau khi kiểm tra, chép forward.yml vào ~/hotel-stack/docker-compose.override.yml khi chưa có file đó. Lệnh chạy Compose gốc không kèm override vẫn dùng json-file. CI/CD không truyền secret hoặc tự cài EFK.

Setup tạo CA riêng, chứng chỉ HTTPS có hạn 365 ngày, khóa ghi chỉ mục, token cho Kibana và mật khẩu ngẫu nhiên trong ~/logging/secrets. Sao lưu kín và gia hạn chứng chỉ trước khi hết hạn. Không commit các file này. Máy mới dùng chứng chỉ có SAN hms-elasticsearch. Đầu gửi kiểm tra chứng chỉ bằng localhost vì đó là SAN dùng chung của cụm cũ và cụm mới. Không tắt xác minh TLS. Chỉ bật Kibana khi đủ RAM.

```bash
docker compose -f logging/docker-compose.yml up -d --no-deps kibana
```

Mở tunnel từ Windows bằng `ssh -N -L 127.0.0.1:5601:127.0.0.1:5601 USER@HOST`. Trên máy mới, dùng tài khoản elastic và mật khẩu trong ~/logging/secrets/elastic_password để quản trị lần đầu. Tạo data view Hotel Logs với mẫu hotel-logs-* và trường thời gian @timestamp. Tạo tài khoản đọc riêng trước khi chia sẻ. Khi xem xong dùng `docker compose -f logging/docker-compose.yml stop kibana`.

## Kiểm chứng trong [Discover](http://127.0.0.1:5601/app/discover)

Chọn 15 phút gần nhất sau khi chuyển và chạy ES|QL.

```esql
FROM hotel-logs-*
| WHERE source == "docker-forward"
| STATS so_log = COUNT(*) BY service, level
| SORT service ASC
```

Trong chế độ KQL dùng `service: "billing-service" and level: "ERROR"` hoặc `correlation_id: "ID-thuc-te"`. Trường @timestamp lấy từ Docker. Trường correlation_id chỉ xuất hiện nếu ứng dụng ghi ID và dòng không bị che. Gateway sinh ID cho mỗi request API và các service chuyển tiếp qua HTTP. Xem [demo truy vết lỗi 400](../docs/correlation-id.md). Các log cũ vẫn tìm được với source là docker.

Bộ lọc che cả dòng nếu phát hiện từ khóa nhạy cảm. Vẫn phải tránh ghi thông tin riêng tư ngay trong ứng dụng. Nếu đích không sẵn sàng quá lâu, bộ đệm Docker và Fluent Bit có giới hạn nên có thể mất log. Theo dõi dung lượng đĩa vì chỉ mục không tự xóa log cũ.
