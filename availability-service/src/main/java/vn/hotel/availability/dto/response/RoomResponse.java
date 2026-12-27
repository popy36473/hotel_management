package vn.hotel.availability.dto.response;

import java.math.BigDecimal;

public record RoomResponse(
    Long id,
    String roomNumber,
    Integer floor,
    String roomType,
    BigDecimal pricePerNight,
    Integer capacity,
    String status,
    String description,
    String amenities) {}
