package vn.hotel.billing.payment;

public interface PaymentProvider {
  record Link(long code, long amount, String currency, String id, String status, String url, String qr) {
    public Link(long code, long amount, String currency, String id, String status, String url) {
      this(code, amount, currency, id, status, url, null);
    }
  }
  record Receipt(long code, long amount, String currency, String linkId, String reference,
                 boolean successful) {}
  record Transfer(String reference, Long amount) {}
  record Remote(long code, long amount, String id, String status, Long received, java.util.List<Transfer> transfers) {
    public boolean hasFunds() {
      return "PAID".equals(status) || !transfers.isEmpty() || (received != null && received > 0);
    }

    public Remote(long code, long amount, String id, String status, Long received) {
      this(code, amount, id, status, received, java.util.List.of());
    }
    public Remote(long code, long amount, String id, String status) {
      this(code, amount, id, status, null);
    }
  }

  boolean configured();

  Link create(long orderCode, long amount, String bookingId, long expiresAt);

  Receipt verify(String rawBody);

  Remote lookup(long orderCode);

  void cancel(String linkId);
}
