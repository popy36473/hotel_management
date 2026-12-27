package vn.hotel.billing.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import vn.hotel.billing.entity.Deposit;

public interface DepositRepository extends JpaRepository<Deposit, Long> {
  Optional<Deposit> findByBookingId(String bookingId);

  @Query("select d.bookingId from Deposit d where d.orderCode = :code")
  Optional<String> bookingFor(long code);

  @Query(value = """
      select booking_id from booking_deposits
      where (status in ('WAITING','PENDING') or cancel_required = true) and next_check <= :now
      order by next_check limit 30
      """, nativeQuery = true)
  List<String> due(long now);

  @org.springframework.data.jpa.repository.Modifying
  @Query(value = """
      insert into deposit_reviews(order_code,payment_reference,received,currency,link_id)
      select :code,:reference,:amount,'VND',:link
      where not exists(select 1 from deposit_reviews where order_code=:code and payment_reference=:reference)
      """, nativeQuery = true)
  int recordUnexpected(long code, String reference, long amount, String link);
}
