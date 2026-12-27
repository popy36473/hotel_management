package vn.hotel.billing.repository;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import vn.hotel.billing.entity.Invoice;

public interface InvoiceRepository extends JpaRepository<Invoice, String> {
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  Optional<Invoice> findLockedByBookingId(String bookingId);

  // A committed freeze is proof of a paid checkout request, even if the HTTP reply was lost.
  @Query(value = """
      select booking_id from invoices
      where frozen = true and checked_out_on is null and state = 'DEPOSIT_PAID'
        and booking_id > :after
      order by booking_id limit 20
      """, nativeQuery = true)
  List<String> pendingCheckouts(String after);
}
