package vn.hotel.billing.dto.request;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record ChargeRequest(
    @NotBlank(message = "Không được để trống")
        @Size(max = 120, message = "Không được quá {max} ký tự")
        String label,
    @Min(value = 1, message = "Giá trị tối thiểu là {value}")
        @Max(value = 100000000, message = "Giá trị tối đa là {value}")
        @NotNull @Digits(integer = 9, fraction = 0) BigDecimal amount,
    @Min(1) @Digits(integer = 3, fraction = 0) BigDecimal quantity, String key) {
  public ChargeRequest {
    if (quantity == null) quantity = BigDecimal.ONE;
  }

  public ChargeRequest(String label, long amount, int quantity, String key) {
    this(label, BigDecimal.valueOf(amount), BigDecimal.valueOf(quantity), key);
  }

  public ChargeRequest(String label, long amount) {
    this(label, amount, 1, java.util.UUID.randomUUID().toString());
  }
}
