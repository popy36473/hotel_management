package vn.hotel.booking.dto.response;

import java.math.BigDecimal;

public record RoomPrice(BigDecimal pricePerNight, String roomType, String roomNumber) {
  public RoomPrice(BigDecimal pricePerNight) {
    this(pricePerNight, null, null);
  }
}
