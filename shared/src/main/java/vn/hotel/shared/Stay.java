package vn.hotel.shared;

import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

public record Stay(
    @NotNull(message = "Thiếu mã phòng") @Positive(message = "Mã phòng phải lớn hơn 0") Long roomId,
    @NotNull(message = "Không được để trống")
        @FutureOrPresent(message = "Ngày nhận phòng không được trong quá khứ")
        LocalDate arrival,
    @NotNull(message = "Không được để trống") LocalDate departure) {
  public long nights() {
    return nightsBetween(arrival, departure);
  }

  public static long nightsBetween(LocalDate arrival, LocalDate departure) {
    long n = ChronoUnit.DAYS.between(arrival, departure);
    if (n < 1 || n > 365) throw new IllegalArgumentException("Kỳ lưu trú phải từ 1 đến 365 đêm");
    return n;
  }

  public long total(long rate) {
    return Math.multiplyExact(nights(), rate);
  }
}
