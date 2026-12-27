package vn.hotel.availability.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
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
@Table(name = "nights")
@IdClass(NightId.class)
public class Night {
  @Id
  @Column(name = "room_id")
  private Long roomId;

  @Id
  @Column(name = "stay_date")
  private LocalDate stayDate;

  @Column(name = "booking_id")
  private String bookingId;
}
