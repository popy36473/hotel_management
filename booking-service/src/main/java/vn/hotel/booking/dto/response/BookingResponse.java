package vn.hotel.booking.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.LocalDate;
import java.time.OffsetDateTime;

public record BookingResponse(
    String id,
    Long customer,
    @JsonProperty("room_id") Long roomId,
    @JsonProperty("room_number") String bookedNumber,
    @JsonProperty("room_type") String bookedType,
    LocalDate arrival,
    LocalDate departure,
    long rate,
    long total,
    String state,
    int rev,
    @JsonProperty("request_key") String requestKey,
    OffsetDateTime created,
    boolean reminded,
    OffsetDateTime cancelledAt,
    String cancellationReason) {}
