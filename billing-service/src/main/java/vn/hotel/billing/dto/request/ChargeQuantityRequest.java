package vn.hotel.billing.dto.request;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

public record ChargeQuantityRequest(
    @NotNull @Min(1) @Digits(integer = 3, fraction = 0) BigDecimal expectedQuantity,
    @NotNull @Min(0) @Digits(integer = 3, fraction = 0) BigDecimal quantity) {}
