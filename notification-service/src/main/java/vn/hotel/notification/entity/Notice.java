package vn.hotel.notification.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "notices")
public class Notice {
  @Id
  @Column(name = "event_id")
  private String eventId;

  @Column(name = "customer")
  private Long customer;

  @Column(name = "booking_id")
  private String bookingId;

  @Column(name = "kind")
  private String kind;

  @Column(name = "sent_at")
  private LocalDateTime sentAt;
}
