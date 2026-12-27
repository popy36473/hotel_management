package vn.hotel.booking;

import static org.mockito.Mockito.*;

import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.kafka.core.KafkaTemplate;
import vn.hotel.booking.entity.Booking;
import vn.hotel.booking.messaging.RoomUsageListener;
import vn.hotel.booking.repository.BookingRepository;
import vn.hotel.shared.RoomUsage;

@DataJpaTest(
    properties =
        "spring.datasource.url=jdbc:h2:mem:booking_usage;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class RoomUsageTest {
  @Autowired BookingRepository bookings;

  @ParameterizedTest
  @CsvSource({
    "PENDING,BUSY",
    "CONFIRMED,BUSY",
    "CHECKED_IN,BUSY",
    "CHECKED_OUT,FREE",
    "CANCELLED,FREE",
    "EXPIRED,FREE"
  })
  void onlyLiveBookingsPreventDeletion(String state, String result) {
    Booking booking = new Booking();
    booking.setId("B");
    booking.setCustomer(1L);
    booking.setRoomId(7L);
    booking.setState(state);
    bookings.saveAndFlush(booking);
    @SuppressWarnings("unchecked")
    KafkaTemplate<String, String> kafka = mock(KafkaTemplate.class);
    var listener = new RoomUsageListener(bookings, kafka);
    listener.check(new ConsumerRecord<>(RoomUsage.QUERY, 0, 0, "check", "7"));
    verify(kafka).send(RoomUsage.BOOKINGS, "check", result);
    String occupancy = RoomUsage.OCCUPANCY + "check";
    listener.check(new ConsumerRecord<>(RoomUsage.QUERY, 0, 0, occupancy, "7"));
    verify(kafka).send(RoomUsage.BOOKINGS, occupancy,
        "CHECKED_IN".equals(state) ? RoomUsage.BUSY : RoomUsage.FREE);
  }
}
