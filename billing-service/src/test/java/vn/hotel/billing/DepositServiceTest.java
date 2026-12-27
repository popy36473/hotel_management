package vn.hotel.billing;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.billing.payment.DepositPolicy;
import vn.hotel.billing.payment.DepositService;
import vn.hotel.billing.payment.PaymentProvider;
import vn.hotel.billing.repository.DepositRepository;
import vn.hotel.billing.repository.InvoiceRepository;
import vn.hotel.shared.Events;

class DepositServiceTest {
  @Test
  void signatureFailureDoesNotTouchTheDatabaseOrOutbox() {
    var invoices = mock(InvoiceRepository.class);
    var payments = mock(DepositRepository.class);
    var events = mock(Events.class);
    var payos = mock(PaymentProvider.class);
    when(payos.configured()).thenReturn(true);
    when(payos.verify("invalid")).thenThrow(new ResponseStatusException(HttpStatus.BAD_REQUEST));
    var service = new DepositService(invoices, payments, payos, events, org.mockito.Mockito.mock(vn.hotel.billing.payment.FinalPaymentService.class));
    assertThrows(ResponseStatusException.class, () -> service.webhook("invalid"));
    verifyNoInteractions(invoices, payments, events);
  }

  @Test
  void integerDongAmountsRoundUpWithoutOverflow() {
    assertEquals(30001, new DepositPolicy(30).amount(100001));
    assertEquals(Long.MAX_VALUE, new DepositPolicy(100).amount(Long.MAX_VALUE));
    assertThrows(IllegalArgumentException.class, () -> new DepositPolicy(0));
    assertThrows(IllegalArgumentException.class, () -> new DepositPolicy(101));
  }
}
