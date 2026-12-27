package vn.hotel.shared;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class StayTest {
  private final LocalDate start = LocalDate.of(2028, 2, 28);

  @Test
  void leapDayAndExclusiveDeparture() {
    Stay stay = new Stay(1L, start, LocalDate.of(2028, 3, 1));
    assertEquals(2, stay.nights());
    assertEquals(1_000_000, stay.total(500_000));
  }

  @Test
  void invalidDates() {
    for (int days : new int[] {-1, 0, 366}) {
      assertThrows(
          IllegalArgumentException.class, () -> new Stay(1L, start, start.plusDays(days)).nights());
    }
  }

  @Test
  void rejectsOverflow() {
    assertThrows(
        ArithmeticException.class,
        () -> new Stay(1L, start, start.plusDays(2)).total(Long.MAX_VALUE));
  }
}
