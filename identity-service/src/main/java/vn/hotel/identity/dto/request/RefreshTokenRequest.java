package vn.hotel.identity.dto.request;

import jakarta.validation.constraints.NotBlank;

public record RefreshTokenRequest(@NotBlank(message = "Không được để trống") String refreshToken) {}
