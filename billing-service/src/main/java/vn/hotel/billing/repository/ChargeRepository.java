package vn.hotel.billing.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.hotel.billing.entity.Charge;

public interface ChargeRepository extends JpaRepository<Charge, String> {
  List<Charge> findByBookingIdAndQuantityGreaterThanOrderByLabelAscIdAsc(String bookingId, int minimum);

  Optional<Charge> findFirstByBookingIdAndLabelAndUnitPriceAndQuantityGreaterThanOrderByIdAsc(
      String bookingId, String label, long price, int minimum);
}
