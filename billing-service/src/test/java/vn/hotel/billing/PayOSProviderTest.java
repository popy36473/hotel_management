package vn.hotel.billing;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.billing.controller.DepositController;
import vn.hotel.billing.payment.DepositService;
import vn.hotel.billing.payment.PayOSProvider;
import vn.hotel.billing.repository.DepositRepository;
import vn.hotel.billing.repository.InvoiceRepository;
import vn.hotel.shared.Events;

class PayOSProviderTest {
  @Test
  void registrationRequiresASignedBodyAndNeverCreditsAnUnknownOrder() throws Exception {
    var json = new ObjectMapper();
    var key = UUID.randomUUID().toString();
    var provider = new PayOSProvider(UUID.randomUUID().toString(), UUID.randomUUID().toString(),
        key, "http://localhost:5173", json);
    var invoices = mock(InvoiceRepository.class);
    var deposits = mock(DepositRepository.class);
    var events = mock(Events.class);
    var service = new DepositService(invoices, deposits, provider, events, org.mockito.Mockito.mock(vn.hotel.billing.payment.FinalPaymentService.class));
    var mvc = MockMvcBuilders.standaloneSetup(new DepositController(service)).build();
    var probe = json.createObjectNode();
    probe.put("code", "00").put("desc", "success").put("success", true);
    probe.putObject("data").put("orderCode", 123).put("amount", 3000)
        .put("description", "VQRIO123").put("accountNumber", "12345678")
        .put("reference", "probe").put("transactionDateTime", "2023-02-04 18:25:00")
        .put("currency", "VND").put("paymentLinkId", "sample").put("code", "00")
        .put("desc", "Thành công");
    signSample(probe, key);
    String path = "/api/payments/payos/webhook";
    mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(probe)))
        .andExpect(status().isOk());
    probe.put("signature", "0".repeat(64));
    mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(probe)))
        .andExpect(status().isBadRequest());
    verify(deposits).bookingFor(123L);
    verifyNoMoreInteractions(deposits);
    verifyNoInteractions(invoices, events);
  }

  @Test
  void verifiesSignedBodyAndRejectsTamperingWithoutCallingTheNetwork() throws Exception {
    var json = new ObjectMapper();
    String ephemeral = UUID.randomUUID().toString();
    var provider = new PayOSProvider(UUID.randomUUID().toString(), UUID.randomUUID().toString(),
        ephemeral, "http://localhost:5173", json);
    var envelope = json.createObjectNode();
    envelope.put("success", true).put("code", "00").put("desc", "success");
    var data = envelope.putObject("data");
    data.put("orderCode", 123L).put("amount", 30000L).put("paymentLinkId", "link")
        .put("reference", "transfer").put("code", "00").put("currency", "VND")
        .put("accountNumber", "123").put("description", "COC PHONG").put("desc", "success")
        .put("transactionDateTime", "2026-01-01 01:00:00").put("counterAccountBankId", "")
        .put("counterAccountBankName", "").put("counterAccountName", "")
        .put("counterAccountNumber", "").put("virtualAccountName", "").put("virtualAccountNumber", "");
    signSample(envelope, ephemeral);
    assertTrue(provider.verify(envelope.toString()).successful());

    // payOS registration: optional counterparty fields may be absent on the wire.
    data.remove("counterAccountName");
    assertThrows(ResponseStatusException.class, () -> provider.verify(envelope.toString()));
    signSample(envelope, ephemeral);
    assertTrue(provider.verify(envelope.toString()).successful());
    envelope.remove("success");
    assertFalse(provider.verify(envelope.toString()).successful());
    envelope.put("success", true);
    data.put("amount", 30001);
    var error = assertThrows(ResponseStatusException.class, () -> provider.verify(envelope.toString()));
    assertEquals(400, error.getStatusCode().value());
    assertThrows(ResponseStatusException.class, () -> provider.verify("{}"));
  }

  private static void signSample(ObjectNode envelope, String ephemeral) throws Exception {
    var data = envelope.path("data");
    var fields = new TreeMap<String, String>();
    data.properties().forEach(entry -> fields.put(entry.getKey(), entry.getValue().asText()));
    var canonical = fields.entrySet().stream().map(e -> e.getKey() + "=" + e.getValue())
        .collect(Collectors.joining("&"));
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(ephemeral.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
    envelope.put("signature", HexFormat.of().formatHex(mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8))));
  }
}
