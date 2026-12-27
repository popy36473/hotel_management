package vn.hotel.booking.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

public record GuestContact(Long id, @JsonProperty("full_name") String fullName, String phone) {}
