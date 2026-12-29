package vn.hotel.booking.service.impl;

import static vn.hotel.shared.Guard.check;
import static vn.hotel.shared.Guard.require;
import static vn.hotel.shared.Guard.staff;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.booking.client.AvailabilityClient;
import vn.hotel.booking.client.BillingClient;
import vn.hotel.booking.dto.request.DebtCheckout;
import vn.hotel.booking.client.GuestClient;
import vn.hotel.booking.client.HotelClient;
import vn.hotel.booking.dto.request.BookingRequest;
import vn.hotel.booking.dto.request.Cancellation;
import vn.hotel.booking.dto.response.BookingResponse;
import vn.hotel.booking.dto.response.DeskStay;
import vn.hotel.booking.entity.Booking;
import vn.hotel.booking.mapper.BookingMapper;
import vn.hotel.booking.repository.BookingRepository;
import vn.hotel.booking.service.BookingService;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.shared.Event;
import vn.hotel.shared.Events;
import vn.hotel.shared.Guard;
import vn.hotel.shared.Stay;
import vn.hotel.shared.exception.BusinessException;

@Service
@Transactional
@RequiredArgsConstructor
public class BookingServiceImpl implements BookingService {
  private final BookingRepository bookings;
  private final BookingMapper mapper;
  private final AvailabilityClient inventory;
  private final HotelClient hotel;
  private final GuestClient guests;
  private final Events events;
  private final BillingClient billing;

  @Override
  public BookingResponse create(Long customer, String key, BookingRequest request) {
    if (key.isBlank() || key.length() > 100) throw new IllegalArgumentException();
    var previous = bookings.findByCustomerAndRequestKey(customer, key);
    if (previous.isPresent()) return mapper.toResponse(previous.get());
    check(guests.ready(customer));
    Stay stay = request.stay();
    var room = hotel.room(stay.roomId());
    long rate = room.pricePerNight().longValueExact();
    Booking b = new Booking();
    b.setBookedType(room.roomType());
    b.setBookedNumber(room.roomNumber());
    b.setId(UUID.randomUUID().toString());
    b.setCustomer(customer);
    b.setRequestKey(key);
    b.setCreated(OffsetDateTime.now());
    b.setRoomId(stay.roomId());
    b.setRate(rate);
    b.setArrival(stay.arrival());
    b.setDeparture(stay.departure());
    b.setTotal(stay.total(rate));
    b.setState("PENDING");
    b.setRev(1);
    bookings.saveAndFlush(b);
    inventory.hold(b.getId(), stay);
    // Sau khi giữ thành công, đọc lại dưới khóa để phát hiện xóa hoặc dừng phòng đồng thời.
    try {
      hotel.room(stay.roomId());
    } catch (RuntimeException ex) {
      inventory.release(b.getId());
      throw ex;
    }
    events.send(
        "booking.created",
        event(b).withHoldUntil(deadline(b)));
    return mapper.toResponse(b);
  }

  @Transactional(readOnly = true)
  @Override
  public List<BookingResponse> list(Jwt user) {
    var results = staff(user) ? bookings.findAll() : bookings.findByCustomer(Guard.userId(user));
    return results.stream().map(mapper::toResponse).toList();
  }

  @Transactional(readOnly = true)
  @Override
  public List<DeskStay> deskStays(Jwt user) {
    require(staff(user));
    return bookings.deskStays(AnalyticsRange.today());
  }

  @Transactional(readOnly = true)
  @Override
  public BookingResponse detail(Jwt user, String id) {
    Booking b = bookings.findById(id).orElseThrow();
    authorize(user, b);
    return mapper.toResponse(b);
  }

  private void authorize(Jwt user, Booking b) {
    require(staff(user) || Guard.userId(user).equals(b.getCustomer()));
  }

  private Booking lock(String id) {
    return bookings.findLockedById(id).orElseThrow();
  }

  private Event event(Booking b) {
    return Event.of(b.getId(), b.getCustomer(), b.getRev(), b.getTotal(), false);
  }

  private long deadline(Booking b) {
    return b.getCreated().plusMinutes(15).toEpochSecond();
  }

  private void transition(Booking b, String state, String topic) {
    b.setState(state);
    b.setRev(b.getRev() + 1);
    Event message = event(b);
    if ("booking.checked-out".equals(topic)) {
      var checkout = OffsetDateTime.now(AnalyticsRange.ZONE);
      b.setCheckedOutOn(checkout.toLocalDate());
      message = message.withCheckout(checkout.toEpochSecond());
    }
    events.send(topic, message);
  }

  @Override
  public void payment(Event paid) {
    if (!events.first(paid)) return;
    Booking b = lock(paid.id());
    if (!"PENDING".equals(b.getState())) return;
    if (!b.getCustomer().equals(paid.owner()) || paid.revision() != b.getRev()
        || paid.holdUntil() == null || paid.holdUntil() != deadline(b)
        || paid.amount() <= 0 || paid.amount() > b.getTotal()) return;
    if (OffsetDateTime.now().toEpochSecond() >= deadline(b)) {
      cancelAndRelease(b, "EXPIRED");
      return;
    }
    if (!paid.fail()) {
      try {
        inventory.confirm(b.getId());
        transition(b, "CONFIRMED", "booking.confirmed");
        return;
      } catch (ResponseStatusException ex) {
        if (ex.getStatusCode().value() != 409) throw ex;
        cancelAndRelease(b, "EXPIRED");
        return;
      }
    }
    cancelAndRelease(b, "CANCELLED");
  }

  @Override
  public void edit(Jwt user, String id, Stay stay) {
    Booking b = lock(id);
    authorize(user, b);
    check("CONFIRMED".equals(b.getState()) && b.getRoomId().equals(stay.roomId()));
    long total = stay.total(b.getRate());
    inventory.hold(id, stay);
    b.setArrival(stay.arrival());
    b.setDeparture(stay.departure());
    b.setTotal(total);
    b.setReminded(false);
    transition(b, "CONFIRMED", "booking.updated");
  }

  private void cancelAndRelease(Booking b, String state) {
    inventory.release(b.getId());
    transition(b, state, "booking.cancelled");
  }

  @Override
  public void cancel(Jwt user, String id, Cancellation cancellation) {
    Booking b = lock(id);
    authorize(user, b);
    if ("CANCELLED".equals(b.getState())) return;
    check(Set.of("PENDING", "CONFIRMED").contains(b.getState()));
    if (cancellation != null) {
      check(b.getState().equals(cancellation.expectedState()));
      b.setCancellationReason(cancellation.reason().strip());
    }
    b.setCancelledAt(OffsetDateTime.now(AnalyticsRange.ZONE));
    b.setCancelledBy(Guard.userId(user));
    cancelAndRelease(b, "CANCELLED");
  }

  @Override
  public void checkIn(Jwt user, String id) {
    require(staff(user));
    Booking b = lock(id);
    LocalDate today = AnalyticsRange.today();
    check("CONFIRMED".equals(b.getState()) && today.equals(b.getArrival()));
    try {
      // Night uniqueness doesn't protect against an earlier guest overstaying.
      if (bookings.lockStayStates(b.getRoomId()).contains("CHECKED_IN"))
        throw new BusinessException("Khách trước chưa trả phòng");
      hotel.room(b.getRoomId());
    } catch (org.springframework.dao.PessimisticLockingFailureException busy) {
      throw new BusinessException("Phòng đang được xử lý, vui lòng thử lại");
    } catch (ResponseStatusException ex) {
      if (ex.getStatusCode().value() != 404) throw ex;
      throw new BusinessException("Phòng chưa sẵn sàng để nhận khách");
    }
    b.setCheckedInOn(today);
    transition(b, "CHECKED_IN", "booking.checked-in");
  }

  @Override
  public void checkOut(Jwt user, String id) {
    require(staff(user));
    completeCheckout(lock(id), false);
  }

  @Override
  public void checkOutDebt(Jwt user, String id, String key, DebtCheckout debt) {
    Guard.requireAdmin(user);
    check(key.matches("[A-Za-z0-9_-]{8,80}") && !debt.reason().isBlank()
        && debt.reason().length() <= 240 && debt.expected().signum() > 0);
    Booking b = lock(id);
    check("CHECKED_IN".equals(b.getState()) || "CHECKED_OUT".equals(b.getState()));
    var instruction = new BillingClient.Debt(b.getCustomer(), b.getRoomId(), b.getTotal(),
        debt.expected().longValueExact(), Guard.userId(user), debt.reason().strip(), key);
    check(Boolean.TRUE.equals(billing.freezeDebt(id, instruction)));
    if ("CHECKED_IN".equals(b.getState())) releaseRoom(b);
  }

  @Override
  public void resumeFrozenCheckout(String id) {
    // Only called with IDs from Billing's durable freeze list. Each retry has its own transaction.
    completeCheckout(lock(id), true);
  }

  private void completeCheckout(Booking b, boolean recovery) {
    if ("CHECKED_OUT".equals(b.getState())) return;
    check("CHECKED_IN".equals(b.getState()));
    String id = b.getId();
    if (!recovery || !billing.frozenDebt(id, b.getTotal())) {
      check(Boolean.TRUE.equals(billing.freeze(id, b.getTotal())));
    }
    releaseRoom(b);
  }

  private void releaseRoom(Booking b) {
    String id = b.getId();
    hotel.requestCleaning(b.getRoomId(), id);
    inventory.release(id);
    transition(b, "CHECKED_OUT", "booking.checked-out");
  }

  @Override
  public void expire() {
    for (Booking b :
        bookings.findByStateAndCreatedBefore("PENDING", OffsetDateTime.now().minusMinutes(15)))
      cancelAndRelease(b, "EXPIRED");
  }

  @Override
  public void reminders() {
    for (Booking b :
        bookings.findByStateAndArrivalAndRemindedFalse("CONFIRMED", AnalyticsRange.today().plusDays(1))) {
      events.send("booking.reminder", event(b));
      b.setReminded(true);
    }
  }
}
