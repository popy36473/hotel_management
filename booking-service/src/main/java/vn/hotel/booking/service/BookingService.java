package vn.hotel.booking.service;

import java.util.List;
import org.springframework.security.oauth2.jwt.Jwt;
import vn.hotel.booking.dto.request.BookingRequest;
import vn.hotel.booking.dto.request.Cancellation;
import vn.hotel.booking.dto.response.BookingResponse;
import vn.hotel.booking.dto.response.DeskStay;
import vn.hotel.shared.Event;
import vn.hotel.shared.Stay;

public interface BookingService {
  BookingResponse create(Long customer, String key, BookingRequest request);

  List<BookingResponse> list(Jwt user);

  List<DeskStay> deskStays(Jwt user);

  BookingResponse detail(Jwt user, String id);

  void payment(Event paid);

  void edit(Jwt user, String id, Stay stay);

  default void cancel(Jwt user, String id) {
    cancel(user, id, null);
  }

  void cancel(Jwt user, String id, Cancellation cancellation);

  void checkIn(Jwt user, String id);

  void checkOut(Jwt user, String id);

  void checkOutDebt(Jwt user, String id, String key, vn.hotel.booking.dto.request.DebtCheckout debt);

  void resumeFrozenCheckout(String id);

  void expire();

  void reminders();
}
