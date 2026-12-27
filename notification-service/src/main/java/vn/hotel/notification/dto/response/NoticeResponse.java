package vn.hotel.notification.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.LocalDateTime;

public record NoticeResponse(
    @JsonProperty("event_id") String eventId,
    Long customer,
    @JsonProperty("booking_id") String bookingId,
    String kind,
    @JsonProperty("sent_at") LocalDateTime sentAt) {}
