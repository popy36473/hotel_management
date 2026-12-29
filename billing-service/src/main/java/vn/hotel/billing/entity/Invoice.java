package vn.hotel.billing.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "invoices")
public class Invoice {
  @Id
  @Column(name = "booking_id")
  private String bookingId;

  @Column(name = "customer")
  private Long customer;

  @Column(name = "room_total")
  private long roomTotal;

  @Column(name = "extras")
  private long extras;

  @Column(name = "state")
  private String state;

  @Column(name = "rev")
  private int rev;

  @Column(name = "checked_out_on")
  private LocalDate checkedOutOn;
  private long finalPaid;
  private long refunded;
  private boolean frozen;
  private boolean reviewing;
  private Long pendingCode;
  private Long debtAmount;
  private Long debtStaff;
  private String debtReason;
  private Long debtRoom;
  private java.time.OffsetDateTime debtAt;
  private String debtKey;

  public boolean outstanding() {
    return checkedOutOn != null && "BALANCE_DUE".equals(state);
  }

  public long net(long deposit) {
    return Math.subtractExact(Math.addExact(deposit, finalPaid), refunded);
  }

  public long remaining(long deposit) {
    return Math.subtractExact(Math.addExact(roomTotal, extras), net(deposit));
  }
}
