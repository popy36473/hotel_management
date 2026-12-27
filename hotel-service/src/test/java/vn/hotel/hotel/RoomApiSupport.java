package vn.hotel.hotel;

import static org.mockito.Mockito.*;

import java.util.List;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.hotel.messaging.RoomUsageCheck;
import vn.hotel.hotel.repository.RoomRepository;

@SpringBootTest(
    properties = {
      "spring.datasource.url=jdbc:h2:mem:room_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
      "eureka.client.enabled=false",
      "spring.cloud.discovery.enabled=false",
      "spring.kafka.listener.auto-startup=false",
      "hotel.internal-key=test-key"
    })
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Transactional
abstract class RoomApiSupport {
  @Autowired MockMvc mvc;
  @Autowired RoomRepository repository;
  @MockitoBean JwtDecoder decoder;
  @MockitoBean RoomUsageCheck usage;

  static final String BASE = "/api/rooms";

  @BeforeEach
  void authenticate() {
    for (String role : List.of("ADMIN", "RECEPTIONIST", "CUSTOMER")) {
      when(decoder.decode(role))
          .thenReturn(
              Jwt.withTokenValue(role)
                  .header("alg", "none")
                  .subject("1")
                  .claim("role", role)
                  .build());
    }
  }

  MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request, String role) {
    return request.header("Authorization", "Bearer " + role);
  }

  MockHttpServletRequestBuilder admin(MockHttpServletRequestBuilder request) {
    return as(request, "ADMIN");
  }
}
