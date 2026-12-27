package vn.hotel.booking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "bookings")
public class Booking {
  @Id
  @Column(name = "id")
  private String id;

  @Column(name = "customer")
  private Long customer;

  @Column(name = "room_id")
  private Long roomId;

  @Column(name = "arrival")
  private LocalDate arrival;

  @Column(name = "departure")
  private LocalDate departure;

  @Column(name = "rate")
  private long rate;

  @Column(name = "total")
  private long total;

  @Column(name = "state")
  private String state;

  @Column(name = "rev")
  private int rev;

  @Column(name = "request_key")
  private String requestKey;

  @Column(name = "created")
  private OffsetDateTime created;

  @Column(name = "reminded")
  private boolean reminded;

  @Column(name = "booked_type")
  private String bookedType;

  @Column(name = "booked_number")
  private String bookedNumber;

  @Column(name = "checked_in_on")
  private LocalDate checkedInOn;

  @Column(name = "checked_out_on")
  private LocalDate checkedOutOn;

  private OffsetDateTime cancelledAt;
  private Long cancelledBy;
  @Column(length = 240)
  private String cancellationReason;
}
