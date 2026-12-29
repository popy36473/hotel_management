package vn.hotel.billing;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.UUID;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.*;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.billing.payment.*;
import vn.hotel.billing.repository.*;
import vn.hotel.billing.mapper.InvoiceMapper;
import vn.hotel.billing.service.impl.BillingServiceImpl;
import vn.hotel.shared.Events;

@DataJpaTest(properties = "spring.datasource.url=jdbc:h2:mem:paymentrace;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class FinalPaymentRaceTest {
  @Autowired InvoiceRepository invoices;
  @Autowired DepositRepository deposits;
  @Autowired ChargeRepository charges;
  @Autowired ChargeChangeRepository changes;
  @Autowired JdbcTemplate db;
  @Autowired PlatformTransactionManager manager;

  @Test
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  void cashAndQrCompeteForOneBalance() throws Exception {
    var id = UUID.randomUUID().toString();
    db.update("""
        insert into invoices(booking_id,customer,room_total,extras,state,rev,refunded)
        values (?,5,2000000,200000,'DEPOSIT_PAID',1,10000)
        """, id);
    db.update("""
        insert into booking_deposits(order_code,booking_id,amount,status,expires_at,version)
        values(123,?,600000,'PAID',0,0)
        """,id);
    var provider = mock(PaymentProvider.class);
    when(provider.configured()).thenReturn(true);
    var service = new FinalPaymentService(invoices,deposits,db,provider,(booking,key) -> 2000000L);
    var admin = Jwt.withTokenValue("test").header("alg","none").subject("7").claim("role","ADMIN").build();
    var tx = new TransactionTemplate(manager);
    var start = new CyclicBarrier(2);
    try (var threads = Executors.newFixedThreadPool(2)) {
      var cash = threads.submit(() -> attempt(start, tx, () -> service.cash(admin,id,"cash-key",2000000,1610000)));
      var qr = threads.submit(() -> attempt(start, tx, () -> service.reserve(admin,id,"payos-key")));
      assertNotEquals(cash.get(10,TimeUnit.SECONDS), qr.get(10,TimeUnit.SECONDS));
      assertEquals(1, db.queryForObject("select count(*) from final_payments where booking_id=?",Integer.class,id));
      assertEquals(1610000, db.queryForObject("select amount from final_payments where booking_id=?",Long.class,id));
    }
  }

  @Test
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  void competingQuantityEditsCannotOverwriteOneAnother() throws Exception {
    var id = UUID.randomUUID().toString();
    var itemId = UUID.randomUUID().toString();
    db.update("""
        insert into invoices(booking_id,customer,room_total,extras,state,rev)
        values (?,5,2000000,10000,'DEPOSIT_PAID',1)
        """, id);
    db.update("""
        insert into booking_deposits(order_code,booking_id,amount,status,expires_at,version)
        values(124,?,600000,'PAID',0,0)
        """, id);
    // Simulate a pre-V9 invoice with one service and no recorded adjustments.
    db.update("insert into charges(id,booking_id,label,amount) values (?,?,'Water',10000)", itemId, id);
    var billing = new BillingServiceImpl(invoices, charges, changes, mock(InvoiceMapper.class),
        mock(Events.class), deposits, new DepositPolicy(30));
    var desk = Jwt.withTokenValue("test").header("alg","none").subject("8").claim("role","RECEPTIONIST").build();
    var tx = new TransactionTemplate(manager);
    var start = new CyclicBarrier(2);
    try (var threads = Executors.newFixedThreadPool(2)) {
      var plus = threads.submit(() -> attempt(start, tx, () ->
          billing.changeQuantity(desk, id, itemId, 1, 2, "increase")));
      var minus = threads.submit(() -> attempt(start, tx, () ->
          billing.changeQuantity(desk, id, itemId, 1, 0, "decrease")));
      boolean increased = plus.get(10, TimeUnit.SECONDS);
      assertNotEquals(increased, minus.get(10, TimeUnit.SECONDS));
      assertEquals(increased ? 2 : 0, charges.findById(itemId).orElseThrow().getQuantity());
      assertEquals(increased ? 20000 : 0, invoices.findById(id).orElseThrow().getExtras());
      assertEquals(1, db.queryForObject("select count(*) from charge_changes where charge_id=?", Integer.class, itemId));
    }
  }

  @Test
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  void twoAdministratorsCannotRecordTheSameRefundTwice() throws Exception {
    var id = UUID.randomUUID().toString();
    db.update("""
        insert into invoices(booking_id,customer,room_total,extras,state,rev)
        values (?,5,2000000,0,'REFUND_PENDING',2)
        """, id);
    db.update("""
        insert into booking_deposits(order_code,booking_id,amount,status,expires_at,version,
        payment_reference,link_id,credited_at)
        values(125,?,600000,'REVIEW',0,0,'receipt','link125',current_timestamp)
        """,id);
    var provider = mock(PaymentProvider.class);
    var work = new ReconciliationService(db,invoices,deposits,provider,
        new FinalPaymentService(invoices,deposits,db,provider,(booking,key) -> 2000000L));
    var tx = new TransactionTemplate(manager);
    var start = new CyclicBarrier(2);
    try (var threads = Executors.newFixedThreadPool(2)) {
      var results = java.util.stream.Stream.of("7","8").map(staff -> threads.submit(() -> {
        var admin = Jwt.withTokenValue("test").header("alg","none").subject(staff).claim("role","ADMIN").build();
        var action = new ReconciliationService.Decision("REFUND", java.math.BigDecimal.valueOf(600000),
            "CASH", "CASH-" + staff, "Guest signed");
        return attempt(start, tx, () -> work.resolve(admin,id,"DEPOSIT","attempt-" + staff,action));
      })).toList();
      assertNotEquals(results.getFirst().get(10,TimeUnit.SECONDS), results.getLast().get(10,TimeUnit.SECONDS));
      assertEquals(1,db.queryForObject("select count(*) from invoice_resolutions where booking_id=?",Integer.class,id));
      assertEquals(600000,invoices.findById(id).orElseThrow().getRefunded());
      verifyNoInteractions(provider);
    }
  }

  @Test
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  void simultaneousDebtCollectionsCreditOnlyOnce() throws Exception {
    var id = UUID.randomUUID().toString();
    db.update("""
        insert into invoices(booking_id,customer,room_total,extras,state,rev,checked_out_on,frozen)
        values (?,5,5000,0,'BALANCE_DUE',4,current_date,true)
        """,id);
    db.update("""
        insert into booking_deposits(order_code,booking_id,amount,status,expires_at,version)
        values(130,?,1500,'PAID',0,0)
        """,id);
    var payments = new FinalPaymentService(invoices,deposits,db,mock(PaymentProvider.class),mock(BookingClient.class));
    var tx = new TransactionTemplate(manager);
    var start = new CyclicBarrier(2);
    try (var pool = Executors.newFixedThreadPool(2)) {
      var results = java.util.stream.Stream.of("7","8").map(staff -> pool.submit(() -> {
        var admin = Jwt.withTokenValue("test").header("alg","none").subject(staff).claim("role","ADMIN").build();
        return attempt(start,tx,() -> payments.cash(admin,id,"cash-key-"+staff,3500,3500));
      })).toList();
      assertNotEquals(results.getFirst().get(10,TimeUnit.SECONDS),results.getLast().get(10,TimeUnit.SECONDS));
      assertEquals(3500,invoices.findById(id).orElseThrow().getFinalPaid());
    }
  }

  private boolean attempt(CyclicBarrier barrier, TransactionTemplate tx, Runnable operation) throws Exception {
    barrier.await(5, TimeUnit.SECONDS);
    try {
      tx.executeWithoutResult(status -> operation.run());
      return true;
    } catch (ResponseStatusException conflict) {
      assertEquals(409,conflict.getStatusCode().value());
      return false;
    }
  }
}
