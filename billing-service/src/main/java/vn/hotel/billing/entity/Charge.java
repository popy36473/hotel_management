package vn.hotel.billing.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "charges")
public class Charge {
  @Id
  @Column(name = "id")
  private String id;

  @Column(name = "booking_id")
  private String bookingId;

  @Column(name = "label")
  private String label;

  @Column(name = "amount")
  private long unitPrice;

  @Column(name = "quantity")
  private int quantity;

  public long getAmount() {
    return Math.multiplyExact(unitPrice, quantity);
  }
}
