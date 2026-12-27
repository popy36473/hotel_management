package vn.hotel.billing.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "charge_changes")
public class ChargeChange {
  @Id private String id;
  private String chargeId;
  private Long staffId;
  private String operation;
  private int previousQuantity;
  private int newQuantity;
}
