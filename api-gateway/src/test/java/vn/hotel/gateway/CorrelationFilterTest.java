package vn.hotel.gateway;

import static org.junit.jupiter.api.Assertions.*;
import static vn.hotel.shared.logging.Correlation.HEADER;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.reactive.server.WebTestClient;

class CorrelationFilterTest {
  @Test
  void replacesUntrustedIdsAndReturnsExactlyOneIdEvenIfBackendAddsHeaders() {
    var received = new AtomicReference<String>();
    var client = WebTestClient.bindToWebHandler(exchange -> {
      var headers = exchange.getRequest().getHeaders();
      var id = headers.getFirst(HEADER);
      UUID.fromString(id);
      assertEquals(List.of(id), headers.get(HEADER));
      received.set(id);
      exchange.getResponse().getHeaders().add(HEADER, "duplicate");
      return exchange.getResponse().setComplete();
    }).webFilter(new CorrelationFilter()).build();
    String supplied = UUID.randomUUID().toString();
    client.get().uri("/api/rooms").header(HEADER, supplied, "spoof").exchange()
        .expectStatus().isOk().expectHeader().values(HEADER, ids -> assertEquals(List.of(received.get()), ids));
    String first = received.get();
    assertNotEquals(supplied, first);
    client.get().uri("/api/rooms").exchange().expectHeader().valueEquals(HEADER, received.get());
    assertNotEquals(first, received.get());
  }
}
