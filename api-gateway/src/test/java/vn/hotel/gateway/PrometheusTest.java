package vn.hotel.gateway;

import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.reactive.AutoConfigureWebTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.WebTestClient;

@SpringBootTest(properties = {
    "eureka.client.enabled=false", "spring.cloud.discovery.enabled=false",
    "management.endpoints.web.exposure.include=health,prometheus"
})
@AutoConfigureObservability
@AutoConfigureWebTestClient
class PrometheusTest {
  @Autowired WebTestClient client;
  @MockitoBean ReactiveJwtDecoder decoder;

  @Test
  void tracesSecurityFailuresButSkipsHealthChecks() {
    client.get().uri("/api/bookings").exchange().expectStatus().isUnauthorized()
        .expectHeader().value("X-Correlation-ID", java.util.UUID::fromString);
    client.get().uri("/actuator/health").exchange().expectHeader().doesNotExist("X-Correlation-ID");
  }

  @Test
  void scrapeIsReadableAndOtherPathsStayProtected() {
    client.get().uri("/actuator/health").exchange().expectStatus().isOk();
    client.get().uri("/actuator/prometheus").exchange().expectStatus().isOk()
        .expectBody(String.class).value(body -> {
          assertTrue(body.contains("jvm_memory_used_bytes{"));
          assertTrue(body.contains("http_server_requests_seconds_count{"));
        });
    client.get().uri("/actuator/env").exchange().expectStatus().isUnauthorized();
    client.post().uri("/actuator/prometheus").exchange().expectStatus().isUnauthorized();
  }
}
