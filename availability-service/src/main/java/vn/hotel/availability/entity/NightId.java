package vn.hotel.availability.entity;

import java.time.LocalDate;

@lombok.Data
@lombok.NoArgsConstructor
@lombok.AllArgsConstructor
public class NightId implements java.io.Serializable {
  private Long roomId;
  private LocalDate stayDate;
}
