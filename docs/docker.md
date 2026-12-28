# Chạy Hotel Management bằng Docker Compose

Một lệnh khởi động 13 container trên Docker Desktop ở chế độ Linux containers hoặc Docker Engine có Compose v2 trên Ubuntu. Hai máy dùng cùng cấu hình và có dữ liệu riêng. IntelliJ dùng để sửa mã nguồn. Gradle, JDK và Node.js phục vụ quá trình build trong Docker.

## 1. Chuyển từ cấu hình cũ

1. Dừng các phiên Spring Boot, dev.py hoặc Vite cũ đang chạy trên máy. Dừng các nhóm hotel-dev và hotel-deploy trong Docker Desktop nếu chúng còn chạy. Giữ lại volume của chúng.
2. Đặt docker-compose.yml cạnh settings.gradle. Dùng 9 Dockerfile backend sẵn có và bộ 3 file trong frontend gồm Dockerfile, nginx.conf, .dockerignore. Giữ .dockerignore ở thư mục gốc.
3. Nếu trước đây bạn đã thay đổi AGENTS.md, hãy gộp các hướng dẫn cần giữ khi cập nhật file. Bỏ các dòng hướng dẫn khởi động riêng bằng IntelliJ trong quy trình cũ.
4. Dùng file Compose mới thay cho hướng dẫn Windows + IntelliJ trong README cũ. Nếu từng tải compose.deploy.yaml, hãy chuyển bản cũ ra ngoài dự án để tránh chạy nhầm.
5. Kiểm tra xem Git đã bỏ qua .env bằng lệnh `git check-ignore .env`. Giữ .env riêng của từng máy, không đưa mật khẩu lên Git.

## 2. Cấu hình trước khi chạy

Trong .env ở thư mục gốc, bỏ dòng COMPOSE_PROFILES=local nếu có. Bỏ các giá trị COMPOSE_FILE hay COMPOSE_PROJECT_NAME còn trỏ đến hệ thống cũ, kể cả trong biến môi trường của terminal. Giữ nguyên các biến khác đang cần.

Thêm dòng HOTEL_ADMIN_PASSWORD với dấu bằng và mật khẩu riêng do bạn chọn. Ví dụ về cú pháp là `HOTEL_ADMIN_PASSWORD='thay-bang-mat-khau-rieng'`. Đổi phần giữa dấu nháy trước khi lưu. Hãy dùng một mật khẩu ngẫu nhiên dài từ 16 đến 48 ký tự, khác giữa máy tính và VPS. Trên Ubuntu, quyền truy cập .env nên giới hạn cho chủ file bằng `chmod 600 .env`.

Identity tạo tài khoản admin@gmail.com khi database chưa có ADMIN. Đổi biến môi trường sau đó không tự đổi mật khẩu của tài khoản đã tạo. Không gửi ảnh file .env hay kết quả đầy đủ của docker compose config.

| Biến tùy chọn | Giá trị mặc định | Tác dụng |
| --- | --- | --- |
| HOTEL_HTTP_BIND | 127.0.0.1 | Địa chỉ máy chủ nhận kết nối đến Nginx |
| HOTEL_HTTP_PORT | 8180 | Cổng web trên máy chạy Docker |
| HOTEL_KAFKA_UI_PORT | 8090 | Cổng giao diện Kafka chỉ đọc, luôn bind trên loopback |
| HOTEL_PUBLIC_URL | http://127.0.0.1 với cổng web đã chọn | Địa chỉ frontend để Billing tạo URL quay về. Dùng HTTPS cho địa chỉ ngoài máy |
| HOTEL_PAYOS_CLIENT_ID, HOTEL_PAYOS_API_KEY, HOTEL_PAYOS_CHECKSUM_KEY | Trống | Chỉ truyền cho Billing khi đã cấu hình riêng môi trường thanh toán |

Tên biến PAYOS_* của bản IntelliJ cũ không tự bật thanh toán. Khi cần thanh toán thật, cấu hình HTTPS, URL quay về và webhook /api/payments/payos/webhook trước. Không dùng giao dịch thật để kiểm thử lần khởi động đầu.

## 3. Kiểm tra và chạy

Từ thư mục gốc của mã nguồn trên mỗi máy, chạy từng lệnh. Xử lý lỗi trước khi tiếp tục.

```sh
docker compose config --quiet
docker compose config --services
docker compose up -d --build --wait --wait-timeout 600
docker compose ps
```

Lần đầu Docker tải image nền, tải thư viện rồi tạo image. Nếu thiếu RAM khi build đồng thời, chạy `docker compose --parallel 1 build` rồi `docker compose up -d --wait --wait-timeout 600`.

| Thành phần | Địa chỉ mặc định |
| --- | --- |
| Website | http://127.0.0.1:8180 |
| Phòng | http://127.0.0.1:8180/rooms |
| API công khai | http://127.0.0.1:8180/api/rooms?page=0&size=1 |
| Kafka UI | http://127.0.0.1:8090 |

Mở trang phòng và tải lại. API phòng cần trả JSON. Database mới có thể chưa có phòng. Eureka có thể cần một lúc để cập nhật danh sách service. Nếu API vẫn lỗi sau khi hệ thống khởi động, xem `docker compose ps -a` và nhật ký của service liên quan, ví dụ `docker compose logs --tail=80 api-gateway hotel-service`. Che mọi thông tin nhạy cảm trước khi chia sẻ nhật ký.

Trên VPS, Nginx chỉ nhận kết nối trên máy chủ theo mặc định. Để kiểm tra từ Windows trước khi cấu hình HTTPS, mở một terminal khác và chạy `ssh -N -L 18180:127.0.0.1:8180 minh@IP_VPS` sau khi thay IP_VPS bằng IP thực. Mở http://127.0.0.1:18180 trên Windows. Giữ phiên SSH trong lúc kiểm tra. Khi công khai ứng dụng, cấu hình HTTPS trên máy chủ và chuyển tiếp tới Nginx. Không mở cổng PostgreSQL, Kafka, Eureka hay các service Java ra Internet.

## 4. Sửa mã và quản lý dữ liệu

- Sửa một service, ví dụ hotel-service, rồi chạy `docker compose up -d --build hotel-service`.
- Sửa React hoặc nginx.conf, chạy `docker compose up -d --build frontend`.
- Sau khi sửa shared, chạy lại lệnh build và khởi động toàn bộ.
- Dừng bằng `docker compose stop`. Nếu code và cấu hình giữ nguyên, khởi động lại bằng `docker compose up -d --wait --wait-timeout 600`.

PostgreSQL tạo 7 database nghiệp vụ khi bắt đầu với volume trống. Khóa và mật khẩu kết nối do container khởi tạo. Chỉ service tương ứng được gắn thư mục cấu hình riêng ở chế độ chỉ đọc. Giữ đồng bộ bản sao lưu của postgres_data và db_keys. Kafka có volume kafka_data. Không dùng lệnh xóa volume khi chỉ muốn dừng ứng dụng.

Dữ liệu của hotel-dev hoặc hotel-deploy không tự chuyển sang hotel-stack. Nếu cần các đơn cũ, hãy sao lưu và lên kế hoạch nhập dữ liệu trước khi nhận đơn thật trong hệ thống mới. Không cho hai PostgreSQL cùng ghi vào một volume.
