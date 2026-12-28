# Hotel Management - Docker Deployment

## Quy tắc vận hành

- Toàn bộ hệ thống chạy bằng Docker Compose.
- Máy cá nhân và VPS sử dụng chung một docker-compose.yml.
- Mỗi microservice có một Dockerfile riêng.
- Không sử dụng Docker Compose Profiles.
- IntelliJ chỉ dùng để chỉnh sửa mã nguồn.
- Không chạy Spring Boot trực tiếp bằng IntelliJ hoặc JAR nền.
- Frontend được build bằng Node.js và phục vụ bằng Nginx.
- Không chạy npm run dev để vận hành hệ thống.

## Docker Compose

- Build và khởi động:
  docker compose up -d --build

- Kiểm tra trạng thái:
  docker compose ps

- Dừng hệ thống:
  docker compose stop

## Bảo mật

- Sử dụng .env để quản lý biến môi trường riêng từng máy.
- Không commit .env lên GitHub.
- Không hardcode mật khẩu hoặc API key.
- Không hiển thị hoặc ghi log khóa payOS.
- Không xóa volume database khi chưa được phép.
- Không tự thực hiện giao dịch thanh toán thật.