package vn.hotel.booking.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.LocalDate;

/** Minimal room-board projection. Never send the guest, rate or cancellation history. */
public record DeskStay(
    String id, @JsonProperty("room_id") Long roomId, String state, LocalDate arrival, LocalDate departure) {}
