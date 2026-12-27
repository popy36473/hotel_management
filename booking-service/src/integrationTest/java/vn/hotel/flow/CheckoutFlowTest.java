package vn.hotel.flow;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Path;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import vn.hotel.availability.service.AvailabilityService;
import vn.hotel.availability.service.impl.AvailabilityServiceImpl;
import vn.hotel.billing.event.consumer.BillingConsumer;
import vn.hotel.billing.mapper.InvoiceMapper;
import vn.hotel.billing.payment.*;
import vn.hotel.billing.service.impl.BillingServiceImpl;
import vn.hotel.booking.client.*;
import vn.hotel.booking.mapper.BookingMapperImpl;
import vn.hotel.booking.messaging.RoomUsageListener;
import vn.hotel.booking.scheduler.CheckoutRecovery;
import vn.hotel.booking.service.BookingService;
import vn.hotel.booking.service.impl.BookingServiceImpl;
import vn.hotel.hotel.dto.request.RoomStatusRequest;
import vn.hotel.hotel.enums.RoomStatus;
import vn.hotel.hotel.mapper.RoomMapperImpl;
import vn.hotel.hotel.messaging.RoomUsageCheck;
import vn.hotel.hotel.service.RoomService;
import vn.hotel.hotel.service.impl.RoomServiceImpl;
import vn.hotel.shared.*;
import vn.hotel.shared.exception.BusinessException;

/** Four independent transactions and databases. Replace only the transports and external providers. */
class CheckoutFlowTest {
  @EnableTransactionManagement
  @EnableJpaRepositories("vn.hotel.booking.repository")
  static class Bookings {}

  @EnableTransactionManagement
  @EnableJpaRepositories("vn.hotel.hotel.repository")
  static class Rooms {}

  @EnableTransactionManagement
  @EnableJpaRepositories("vn.hotel.availability.repository")
  static class Inventory {}

  @EnableTransactionManagement(proxyTargetClass = true)
  @EnableJpaRepositories("vn.hotel.billing.repository")
  static class Payments {}

  private static AnnotationConfigApplicationContext database(String service, Class<?>... beans) {
    var source = new DriverManagerDataSource(
        "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "sa", "");
    var location = Path.of("..", service + "-service", "src/main/resources/db/migration")
        .toAbsolutePath().normalize();
    Flyway.configure().locations("filesystem:" + location).dataSource(source).load().migrate();
    var context = new AnnotationConfigApplicationContext();
    var factory = new LocalContainerEntityManagerFactoryBean();
    factory.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
    factory.setDataSource(source);
    factory.setPackagesToScan("vn.hotel." + service + ".entity");
    factory.setJpaPropertyMap(Map.of("hibernate.physical_naming_strategy",
        "org.hibernate.boot.model.naming.CamelCaseToUnderscoresNamingStrategy"));
    context.registerBean("entityManagerFactory", LocalContainerEntityManagerFactoryBean.class, () -> factory);
    context.registerBean("transactionManager", JpaTransactionManager.class,
        () -> new JpaTransactionManager(factory.getObject()));
    context.registerBean(JdbcTemplate.class, () -> new JdbcTemplate(source));
    context.registerBean(ObjectMapper.class, () -> new ObjectMapper());
    context.register(Events.class);
    context.register(beans);
    return context;
  }

  @Test
  @SuppressWarnings("unchecked")
  void paidCheckoutSurvivesLostReleaseAckAndRequiresHousekeeping() {
    var desk = Jwt.withTokenValue("test").subject("2").header("alg", "none")
        .claim("role", "RECEPTIONIST").build();
    var today = AnalyticsRange.today();
    String id = UUID.randomUUID().toString();
    try (var booking = database("booking", Bookings.class, BookingMapperImpl.class, BookingServiceImpl.class);
         var hotel = database("hotel", Rooms.class, RoomServiceImpl.class, RoomMapperImpl.class, RoomUsageCheck.class);
         var inventory = database("availability", Inventory.class, AvailabilityServiceImpl.class);
         var billing = database("billing", Payments.class, BillingServiceImpl.class, FinalPaymentService.class,
             BillingConsumer.class)) {
      var clients = booking.getBeanFactory();
      var bills = mock(BillingClient.class);
      var rooms = mock(HotelClient.class);
      var holds = mock(AvailabilityClient.class);
      clients.registerSingleton("billing", bills);
      clients.registerSingleton("hotel", rooms);
      clients.registerSingleton("inventory", holds);
      clients.registerSingleton("guests", mock(GuestClient.class));
      KafkaTemplate<String, String> kafka = mock(KafkaTemplate.class);
      clients.registerSingleton("kafka", kafka);
      booking.register(RoomUsageListener.class);
      hotel.getBeanFactory().registerSingleton("kafka", kafka);
      inventory.getBeanFactory().registerSingleton("hotel", mock(vn.hotel.availability.client.HotelClient.class));
      var providers = billing.getBeanFactory();
      providers.registerSingleton("provider", mock(PaymentProvider.class));
      providers.registerSingleton("bookings", mock(BookingClient.class));
      providers.registerSingleton("mapper", mock(InvoiceMapper.class));
      providers.registerSingleton("policy", new DepositPolicy(30));
      for (var context : java.util.List.of(booking, hotel, inventory, billing)) context.refresh();

      var stays = booking.getBean(BookingService.class);
      var bookings = booking.getBean(JdbcTemplate.class);
      var payments = billing.getBean(FinalPaymentService.class);
      var invoices = billing.getBean(JdbcTemplate.class);
      var service = hotel.getBean(RoomService.class);
      var nights = inventory.getBean(JdbcTemplate.class);
      bookings.update("""
          insert into bookings(id,customer,room_id,state,arrival,departure,total,rate,rev,request_key)
          values(?,1,1,'CHECKED_IN',?,?,500000,500000,3,?)
          """, id, today, today.plusDays(1), id);
      nights.update("insert into holds(id,room_id,confirmed) values(?,1,true)", id);
      nights.update("insert into nights(room_id,stay_date,booking_id) values(1,?,?)", today, id);
      invoices.update("""
          insert into invoices(booking_id,customer,room_total,extras,final_paid,state,rev)
          values(?,1,500000,0,350000,'DEPOSIT_PAID',1)
          """, id);
      invoices.update("""
          insert into booking_deposits(order_code,booking_id,amount,expires_at,status,version)
          values(100,?,150000,1,'PAID',0)
          """, id);

      // Deliver the request and its reply through the real listeners with the same correlation key.
      when(kafka.send(anyString(), anyString(), anyString())).thenAnswer(call -> {
        String topic = call.getArgument(0);
        var record = new ConsumerRecord<String, String>(topic, 0, 0, call.getArgument(1), call.getArgument(2));
        if (RoomUsage.QUERY.equals(topic)) booking.getBean(RoomUsageListener.class).check(record);
        else hotel.getBean(RoomUsageCheck.class).receive(record);
        return CompletableFuture.completedFuture(null);
      });
      when(bills.freeze(id, 500000)).thenAnswer(call -> payments.freeze(id, 500000));
      when(bills.pendingCheckouts("")).thenAnswer(call -> payments.pendingCheckouts(""));
      doAnswer(call -> {
        service.requestCleaning(1L, id);
        return null;
      }).when(rooms).requestCleaning(1L, id);
      var loseReply = new AtomicBoolean(true);
      doAnswer(call -> {
        inventory.getBean(AvailabilityService.class).release(id);
        if (loseReply.getAndSet(false)) throw new IllegalStateException("lost acknowledgement");
        return null;
      }).when(holds).release(id);

      var clean = new RoomStatusRequest(RoomStatus.ACTIVE);
      assertThrows(BusinessException.class, () ->
          service.changeStatus(desk, 1L, new RoomStatusRequest(RoomStatus.MAINTENANCE)));
      assertEquals("lost acknowledgement", assertThrows(IllegalStateException.class,
          () -> stays.checkOut(desk, id)).getMessage());
      assertEquals("CHECKED_IN", stays.detail(desk, id).state());
      assertTrue(payments.pendingCheckouts("").contains(id));
      assertEquals(0, nights.queryForObject("select count(*) from nights", Integer.class));
      assertEquals(RoomStatus.CLEANING, service.detail(desk, 1L).status());
      assertThrows(BusinessException.class, () -> service.changeStatus(desk, 1L, clean));

      new CheckoutRecovery(bills, stays).retry();
      assertEquals("CHECKED_OUT", stays.detail(desk, id).state());
      assertEquals(RoomStatus.CLEANING, service.detail(desk, 1L).status());
      var payload = bookings.queryForObject("select payload from outbox where topic='booking.checked-out'",
          String.class);
      var event = new ConsumerRecord<>("booking.checked-out", 0, 0, id, payload);
      var consumer = billing.getBean(BillingConsumer.class);
      consumer.receive(event);
      consumer.receive(event);
      assertTrue(payments.pendingCheckouts("").isEmpty());
      assertEquals("SETTLED", invoices.queryForObject("select state from invoices", String.class));
      service.changeStatus(desk, 1L, clean);
      service.requestCleaning(1L, id);
      assertEquals(RoomStatus.ACTIVE, service.bookableRoom(1L).status());
    }
  }
}
