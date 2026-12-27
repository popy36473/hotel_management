package vn.hotel.billing.service;

import org.springframework.security.oauth2.jwt.Jwt;
import vn.hotel.billing.dto.request.ChargeRequest;
import vn.hotel.billing.dto.response.InvoiceResponse;
import vn.hotel.shared.Event;

public interface BillingService {
  void handle(String topic, Event event);

  InvoiceResponse invoice(Jwt user, String id);

  void charge(Jwt user, String id, ChargeRequest request);

  void changeQuantity(Jwt user, String id, String itemId, int expected, int quantity, String key);
}
