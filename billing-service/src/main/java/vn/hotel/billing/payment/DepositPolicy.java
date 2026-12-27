package vn.hotel.billing.payment;

import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class DepositPolicy {
  private final int percent;

  public DepositPolicy(@Value("${hotel.deposit.percent}") int percent) {
    if (percent < 1 || percent > 100) throw new IllegalArgumentException("Invalid deposit percentage");
    this.percent = percent;
  }

  public int percent() {
    return percent;
  }

  public long amount(long total) {
    if (total <= 0) throw new IllegalArgumentException("Invalid booking total");
    return BigDecimal.valueOf(total).multiply(BigDecimal.valueOf(percent, 2))
        .setScale(0, RoundingMode.CEILING).longValueExact();
  }
}
