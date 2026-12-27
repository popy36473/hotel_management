package vn.hotel.gateway;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.gateway.route.RouteLocator;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.security.web.server.WebFilterChainProxy;
import org.springframework.test.web.reactive.server.WebTestClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import reactor.core.publisher.Mono;

@SpringBootTest(
    properties = {"eureka.client.enabled=false", "spring.cloud.discovery.enabled=false"})
class RoomRoutingTest {
  @Autowired RouteLocator routes;
  @Autowired SecurityWebFilterChain security;
  @MockitoBean ReactiveJwtDecoder decoder;

  @Test
  void dashboardRequestsAreAdminOnlyEvenOnPublicInventoryRoutes() {
    var client = WebTestClient.bindToWebHandler(exchange -> exchange.getResponse().setComplete())
        .webFilter(new WebFilterChainProxy(security)).build();
    for (String role : List.of("CUSTOMER", "RECEPTIONIST", "ADMIN")) {
      var token = Jwt.withTokenValue(role).subject("8").header("alg", "none").claim("role", role).build();
      org.mockito.Mockito.when(decoder.decode(role)).thenReturn(Mono.just(token));
    }
    for (String path : List.of("/api/bookings/analytics/summary", "/api/bookings/analytics/availability",
        "/api/bookings/analytics/today", "/api/rooms/analytics/summary", "/api/invoices/analytics/summary")) {
      client.get().uri(path).exchange().expectStatus().isUnauthorized();
      client.get().uri(path).headers(h -> h.setBearerAuth("CUSTOMER")).exchange().expectStatus().isForbidden();
      client.get().uri(path).headers(h -> h.setBearerAuth("RECEPTIONIST")).exchange().expectStatus().isForbidden();
      client.get().uri(path).headers(h -> h.setBearerAuth("ADMIN")).exchange().expectStatus().isOk();
    }
  }

  @Test
  void onlyRoomRoutesReachHotel() {
    var route = routes.getRoutes().filter(r -> r.getId().equals("hotel")).single().block();
    assertEquals("lb://hotel-service", route.getUri().toString());
    for (String path :
        List.of(
            "/api/rooms",
            "/api/rooms/1",
            "/api/rooms/1/status",
            "/api/hotels",
            "/api/room-types",
            "/api/room-types/1",
            "/api/amenities",
            "/internal/rooms")) {
      var exchange = MockServerWebExchange.from(MockServerHttpRequest.get(path));
      assertEquals(
          path.startsWith("/api/rooms") || path.startsWith("/api/room-types"),
          Mono.from(route.getPredicate().apply(exchange)).block());
    }
  }

  @Test
  void onlyGetIsPublic() {
    var client =
        WebTestClient.bindToWebHandler(exchange -> exchange.getResponse().setComplete())
            .webFilter(new WebFilterChainProxy(security))
            .build();
    client.get().uri("/api/room-types").exchange().expectStatus().isOk();
    client.get().uri("/api/room-types/1").exchange().expectStatus().isOk();
    client.post().uri("/api/room-types").exchange().expectStatus().isUnauthorized();
    client.put().uri("/api/room-types/1").exchange().expectStatus().isUnauthorized();
    client.delete().uri("/api/room-types/1").exchange().expectStatus().isUnauthorized();
    client.get().uri("/api/rooms").exchange().expectStatus().isOk();
    client.get().uri("/api/rooms/1").exchange().expectStatus().isOk();
    client.post().uri("/api/rooms").exchange().expectStatus().isUnauthorized();
    client.put().uri("/api/rooms/1").exchange().expectStatus().isUnauthorized();
    client.delete().uri("/api/rooms/1").exchange().expectStatus().isUnauthorized();
    client.patch().uri("/api/rooms/1/status").exchange().expectStatus().isUnauthorized();
    client.get().uri("/internal/rooms").exchange().expectStatus().isUnauthorized();
    client.post().uri("/api/payments/payos/webhook").exchange().expectStatus().isOk();
    client.get().uri("/api/payments/payos/webhook").exchange().expectStatus().isUnauthorized();
    client.get().uri("/api/payments/bookings/1").exchange().expectStatus().isUnauthorized();
    client.post().uri("/api/payments/bookings/1/link").exchange().expectStatus().isUnauthorized();
  }
}
