package vn.hotel.identity;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import vn.hotel.identity.config.AdminBootstrap;

@SpringBootTest(
    properties = {
      "eureka.client.enabled=false",
      "spring.cloud.discovery.enabled=false",
      "spring.datasource.url=jdbc:h2:mem:auth_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
      "spring.kafka.bootstrap-servers=127.0.0.1:1"
    })
@AutoConfigureMockMvc
class AuthApiTest {
  @MockitoBean private AdminBootstrap bootstrap;
  @Autowired private MockMvc mvc;

  @ParameterizedTest
  @CsvSource({
    "bad,12345678,email",
    "valid@example.com,123,password",
    "'',12345678,email",
    "valid@example.com,'',password"
  })
  void invalidRegistration(String email, String password, String field) throws Exception {
    mvc.perform(
            post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {"email":"%s","password":"%s"}
                    """
                        .formatted(email, password)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.status").value("BAD_REQUEST"))
        .andExpect(jsonPath("$.success").value(false))
        .andExpect(jsonPath("$.errors." + field).isNotEmpty());
  }

  @Test
  void malformedJson() throws Exception {
    mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content("{"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.status").value("BAD_REQUEST"));
  }

  @Test
  void authenticationRequired() throws Exception {
    mvc.perform(get("/api/auth/me"))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.status").value("UNAUTHORIZED"));
  }

  @Test
  void jwksRemainsUnwrapped() throws Exception {
    mvc.perform(get("/keys"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.keys").isArray())
        .andExpect(jsonPath("$.success").doesNotExist());
  }
}
