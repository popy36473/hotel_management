package vn.hotel.booking.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record Cancellation(
    @NotBlank @Size(max = 240) String reason,
    @NotBlank @Pattern(regexp = "PENDING|CONFIRMED") String expectedState) {}
