package vn.hotel.booking.dto.request;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;

public record DebtCheckout(@NotBlank @Size(max = 240) String reason,
    @NotNull @Positive @Digits(integer = 16, fraction = 0) BigDecimal expected) {}
