package vn.hotel.booking.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import vn.hotel.shared.Stay;

public record BookingRequest(
    @NotNull(message = "Không được để trống") @Valid Stay stay, boolean simulateFailure) {}
