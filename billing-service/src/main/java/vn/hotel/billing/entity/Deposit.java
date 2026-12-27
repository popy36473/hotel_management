package vn.hotel.billing.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "booking_deposits")
@Getter
@Setter
@NoArgsConstructor
public class Deposit {
  public enum Status {
    WAITING, PENDING, PAID, EXPIRED, CANCELLED, FAILED, REVIEW, REFUNDED
  }

  @Id private Long orderCode;
  private String bookingId;
  private long amount;
  private Integer depositPercent;
  private long expiresAt;
  @Enumerated(EnumType.STRING)
  private Status status;
  private String linkId;
  private String checkoutUrl;
  private String paymentReference;
  @Column(name = "credited_at")
  private OffsetDateTime creditedAt;
  private boolean cancelRequired;
  private boolean webhookPending;
  private long nextCheck;
  @Version private Long version;

  public Deposit(long code, String bookingId, long amount, int depositPercent, long expiresAt) {
    this.orderCode = code;
    this.bookingId = bookingId;
    this.amount = amount;
    this.depositPercent = depositPercent;
    this.expiresAt = expiresAt;
    status = Status.WAITING;
    nextCheck = expiresAt;
  }

  public boolean open() {
    return status == Status.WAITING || status == Status.PENDING;
  }

  public void close(Status reason) {
    if (status == Status.REFUNDED) return;
    if (paymentReference != null) {
      status = Status.REVIEW;
      cancelRequired = false;
    } else if (open()) {
      cancelRequired = linkId != null;
      status = reason;
      nextCheck = 0;
    }
    checkoutUrl = null;
  }
}
