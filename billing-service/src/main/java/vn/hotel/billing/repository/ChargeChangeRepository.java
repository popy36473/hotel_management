package vn.hotel.billing.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.hotel.billing.entity.ChargeChange;

public interface ChargeChangeRepository extends JpaRepository<ChargeChange, String> {}
