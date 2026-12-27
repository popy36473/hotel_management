package vn.hotel.guest.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ProfileRequest(
    @NotBlank(message = "Không được để trống")
        @Size(max = 120, message = "Không được quá {max} ký tự")
        String fullName,
    @NotBlank(message = "Không được để trống")
        @Size(max = 32, message = "Không được quá {max} ký tự")
        String phone) {}
