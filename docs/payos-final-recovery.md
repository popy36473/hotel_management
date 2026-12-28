# Phục hồi đơn cuối kỳ 3.500 VNĐ

Tạm dừng thu tiền cho booking này. Sau khi triển khai, mở chi tiết hóa đơn và
chọn **Kiểm tra lại trạng thái**. Xem mã đơn và lỗi đã lọc bằng lệnh sau.

```sh
docker compose logs --since 15m billing-service | grep 'payOS final'
docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d billing_db'
```

Trong psql, kiểm tra đơn hiện tại.

```sql
SELECT p.order_code, p.amount, p.status, to_timestamp(p.expires_at) AS expires,
       p.link_id, p.payment_reference IS NOT NULL AS has_receipt, i.reviewing
FROM invoices i JOIN final_payments p
  ON p.booking_id=i.booking_id AND p.order_code=i.pending_code
WHERE i.booking_id='8d0ccec1-e4ec-4862-9e90-473473fb8cd2';
```

Nếu không còn đơn chờ, tải lại hóa đơn và kiểm tra số dư. Nếu có link hợp lệ,
dùng lại link. Nếu có tiền về hoặc webhook đang chờ, dừng thu và đối soát.

## Chỉ xử lý thủ công khi đơn cũ bị xung đột

Đối chiếu chính xác orderCode trên đúng kênh payOS, lịch sử chuyển khoản và
webhook. Nếu mã trùng với đơn khác, yêu cầu payOS xác nhận đơn đó thuộc giao
dịch khác và không có link hay khoản thu nào cho đơn 3.500 này. Không hủy
link của đơn khác. Chỉ tiếp tục sau khi xác nhận không có khoản thu, không
còn link có thể thanh toán và đơn đã hết hạn. Lỗi 409, timeout hoặc tìm
không thấy theo số tiền trên dashboard chưa đủ để kết luận.

Lưu bằng chứng đối soát và sao lưu theo quy trình VPS. Trong psql, nhập mã
đã xác minh khi được hỏi. Câu lệnh chỉ áp dụng cho booking và số dư này.

```sql
\prompt 'orderCode da doi soat: ' verified_code
BEGIN;
SELECT pending_code FROM invoices
WHERE booking_id='8d0ccec1-e4ec-4862-9e90-473473fb8cd2' FOR UPDATE;
WITH released AS (
  UPDATE final_payments p SET status='FAILED'
  FROM invoices i JOIN booking_deposits d USING (booking_id)
  WHERE i.booking_id='8d0ccec1-e4ec-4862-9e90-473473fb8cd2'
    AND i.state='DEPOSIT_PAID' AND NOT i.frozen AND NOT i.reviewing
    AND i.checked_out_on IS NULL AND i.room_total+i.extras=5000
    AND i.final_paid=0 AND i.refunded=0 AND d.status='PAID' AND d.amount=1500
    AND p.booking_id=i.booking_id AND p.order_code=i.pending_code
    AND p.order_code=:'verified_code'::bigint AND p.amount=3500
    AND p.method='PAYOS' AND p.status='PENDING' AND p.payment_reference IS NULL
    AND p.link_id IS NULL AND p.checkout_url IS NULL AND p.qr IS NULL
    AND p.paid_at IS NULL AND p.expires_at < extract(epoch FROM now())
    AND NOT EXISTS (SELECT 1 FROM payment_reviews r WHERE r.order_code=p.order_code)
  RETURNING p.booking_id,p.order_code
)
UPDATE invoices i SET pending_code=NULL FROM released r
WHERE i.booking_id=r.booking_id AND i.pending_code=r.order_code
RETURNING i.booking_id,r.order_code;
```

Chỉ chạy `COMMIT;` nếu kết quả trả đúng một dòng với booking và orderCode đã
xác minh. Nếu khác, chạy `ROLLBACK;` và dừng. Sau khi commit, tải lại hóa đơn,
kiểm tra còn đúng 3.500 VNĐ rồi chọn **Thanh toán → QR payOS → Tạo QR payOS**
một lần. Chờ webhook xác minh trước khi trả phòng.
