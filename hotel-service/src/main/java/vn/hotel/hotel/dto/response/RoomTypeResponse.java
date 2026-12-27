package vn.hotel.hotel.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record RoomTypeResponse(
    Long id,
    String name,
    Integer capacity,
    BigDecimal pricePerNight,
    String amenities,
    String description,
    LocalDateTime createdAt,
    LocalDateTime updatedAt) {}
