# Phát triển local

- Docker chỉ chạy PostgreSQL, Kafka và Kafka UI.
- Chạy cả 9 ứng dụng Spring Boot bằng IntelliJ. Không tự chuyển service sang Docker hoặc chạy JAR nền.
- Dùng cấu hình `.run/BillingApplication.run.xml` để IntelliJ nạp `.env` ở gốc cho Billing. Không hiển thị, sao chép hoặc ghi log giá trị khóa.
- Frontend chạy bằng `npm run dev` trong `frontend`.
