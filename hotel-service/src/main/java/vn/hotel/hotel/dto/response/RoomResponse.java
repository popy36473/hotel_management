package vn.hotel.hotel.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import vn.hotel.hotel.enums.RoomStatus;

public record RoomResponse(
    Long id,
    String roomNumber,
    Integer floor,
    Long roomTypeId,
    String roomType,
    BigDecimal pricePerNight,
    Integer capacity,
    RoomStatus status,
    String description,
    String amenities,
    LocalDateTime createdAt,
    LocalDateTime updatedAt) {}
