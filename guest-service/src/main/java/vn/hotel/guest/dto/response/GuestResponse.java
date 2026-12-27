package vn.hotel.guest.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

public record GuestResponse(Long id, @JsonProperty("full_name") String fullName, String phone) {}
