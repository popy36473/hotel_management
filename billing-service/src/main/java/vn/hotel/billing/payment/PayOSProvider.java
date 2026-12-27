package vn.hotel.billing.payment;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import vn.payos.PayOS;
import vn.payos.core.ClientOptions;
import vn.payos.model.v2.paymentRequests.CreatePaymentLinkRequest;
import vn.payos.model.webhooks.Webhook;

@Component
public class PayOSProvider implements PaymentProvider {
  private static final Logger log = LoggerFactory.getLogger(PayOSProvider.class);
  private final PayOS client;
  private final String frontend;
  private final ObjectMapper json;

  public PayOSProvider(
      @Value("${PAYOS_CLIENT_ID:}") String clientId,
      @Value("${PAYOS_API_KEY:}") String apiKey,
      @Value("${PAYOS_CHECKSUM_KEY:}") String checksumKey,
      @Value("${hotel.deposit.frontend-url}") String frontend,
      ObjectMapper json) {
    URI origin = URI.create(frontend);
    boolean local = "localhost".equals(origin.getHost()) || "127.0.0.1".equals(origin.getHost());
    if (origin.getHost() == null || origin.getUserInfo() != null || origin.getQuery() != null
        || origin.getFragment() != null || !origin.getPath().matches("/?")
        || !("https".equals(origin.getScheme()) || (local && "http".equals(origin.getScheme())))) {
      throw new IllegalArgumentException("Invalid PAYOS_FRONTEND_URL");
    }
    this.frontend = frontend.replaceFirst("/$", "");
    this.json = json.copy().enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
        .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    this.client = clientId.isBlank() || apiKey.isBlank() || checksumKey.isBlank() ? null :
        new PayOS(ClientOptions.builder().clientId(clientId).apiKey(apiKey).checksumKey(checksumKey)
            .baseURL("https://api-merchant.payos.vn").maxRetries(0).timeoutMs(5000).build());
  }

  @Override
  public boolean configured() {
    return client != null;
  }

  @Override
  public Link create(long orderCode, long amount, String bookingId, long expiresAt) {
    boolean settlement = orderCode >= 1_000_000_000_000_000L;
    String back = frontend + (settlement ? "/admin/invoices/" : "/bookings/") + UUID.fromString(bookingId);
    var request = CreatePaymentLinkRequest.builder()
        .orderCode(orderCode).amount(amount).description(settlement ? "THANH TOAN PHONG" : "COC PHONG")
        .returnUrl(back).cancelUrl(back).expiredAt(expiresAt).build();
    var response = client.paymentRequests().create(request);
    return new Link(response.getOrderCode(), response.getAmount(), response.getCurrency(),
        response.getPaymentLinkId(), response.getStatus().name(), response.getCheckoutUrl(), response.getQrCode());
  }

  @Override
  public Receipt verify(String rawBody) {
    String phase = "JSON";
    try {
      var envelope = json.readTree(rawBody);
      var data = envelope.path("data");
      phase = "envelope";
      if (!data.isObject() || !envelope.path("signature").isTextual()
          || (envelope.has("success") && !envelope.path("success").isBoolean())) {
        throw new IllegalArgumentException();
      }
      // Verify exactly the fields payOS signed. Mapping to WebhookData first can add
      // absent optional fields as null or discard fields unknown to this SDK version.
      phase = "signature";
      String supplied = envelope.path("signature").textValue();
      if (!supplied.matches("[0-9a-fA-F]{64}")) throw new IllegalArgumentException();
      String expected = client.getCrypto().createSignatureFromObj(data, client.getOptions().getChecksumKey());
      if (!MessageDigest.isEqual(HexFormat.of().parseHex(expected), HexFormat.of().parseHex(supplied))) {
        throw new IllegalArgumentException();
      }
      phase = "DTO";
      if (!data.path("amount").isIntegralNumber() || !data.path("amount").canConvertToLong()
          || !data.path("orderCode").isIntegralNumber() || !data.path("orderCode").canConvertToLong()
          || !data.path("code").isTextual() || !envelope.path("code").isTextual()) {
        throw new IllegalArgumentException();
      }
      var webhook = json.treeToValue(envelope, Webhook.class);
      var signed = webhook.getData();
      return new Receipt(signed.getOrderCode(), signed.getAmount(), signed.getCurrency(),
          signed.getPaymentLinkId(), signed.getReference(),
          Boolean.TRUE.equals(webhook.getSuccess()) && "00".equals(webhook.getCode())
              && "00".equals(signed.getCode()));
    } catch (Exception invalid) {
      // Never include SDK exceptions, request contents or signature material in error responses.
      log.warn("payOS webhook rejected at {}", phase);
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
  }

  @Override
  public Remote lookup(long orderCode) {
    var link = client.paymentRequests().get(orderCode);
    return new Remote(link.getOrderCode(), link.getAmount(), link.getId(), link.getStatus().name(), link.getAmountPaid(),
        link.getTransactions() == null ? java.util.List.of() : link.getTransactions().stream()
            .map(t -> new Transfer(t.getReference(), t.getAmount())).toList());
  }

  @Override
  public void cancel(String linkId) {
    client.paymentRequests().cancel(linkId);
  }
}
