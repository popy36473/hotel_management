package vn.hotel.billing.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

public record ChargeResponse(
    String id, @JsonProperty("booking_id") String bookingId, String label,
    long amount, @JsonProperty("unit_price") long unitPrice, int quantity) {}
