package vn.hotel.notification.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.hotel.notification.entity.Notice;

public interface NoticeRepository extends JpaRepository<Notice, String> {
  List<Notice> findAllByCustomerOrderBySentAtDesc(Long customer);
}
