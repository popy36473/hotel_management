package vn.hotel.identity;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.identity.config.AdminBootstrap;
import vn.hotel.identity.dto.request.ChangePasswordRequest;
import vn.hotel.identity.dto.request.RegisterRequest;
import vn.hotel.identity.entity.Account;
import vn.hotel.identity.repository.AccountRepository;
import vn.hotel.identity.service.AuthService;

@SpringBootTest(
    properties = {
      "eureka.client.enabled=false",
      "spring.cloud.discovery.enabled=false",
      "spring.datasource.url=jdbc:h2:mem:admin_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
      "spring.kafka.bootstrap-servers=127.0.0.1:1"
    })
@Transactional
class AdminBootstrapTest {
  private static final String EMAIL = "admin@gmail.com";
  @MockitoBean private AdminBootstrap startupRunner;
  @Autowired private AuthService auth;
  @Autowired private AccountRepository accounts;
  @Autowired private PasswordEncoder encoder;

  // Run inside each test's rollback transaction with an isolated environment.
  private void start(String password, String... profiles) {
    ConfigurableEnvironment env = mock(ConfigurableEnvironment.class);
    when(env.getActiveProfiles()).thenReturn(profiles);
    when(env.getSystemEnvironment())
        .thenReturn(password == null ? Map.of() : Map.of("HOTEL_ADMIN_PASSWORD", password));
    new AdminBootstrap(auth, env).run(new DefaultApplicationArguments());
  }

  @Test
  void localClassesStartWithCustomerAndNoEnvironmentVariable() {
    auth.register(new RegisterRequest("guest@example.org", "guest-pass"));
    start(null);
    Account admin = accounts.findByEmail(EMAIL).orElseThrow();
    assertEquals("ADMIN", admin.getRole());
    assertNotEquals("12345678", admin.getHash());
    assertTrue(encoder.matches("12345678", admin.getHash()));
    assertEquals("CUSTOMER", accounts.findByEmail("guest@example.org").orElseThrow().getRole());
  }

  @Test
  void passwordChangeSurvivesRestartAndNewEnvironmentValue() {
    start(null, "local");
    Account admin = accounts.findByEmail(EMAIL).orElseThrow();
    auth.change(admin.getId(), new ChangePasswordRequest("12345678", "changed-pass"));
    String changed = admin.getHash();
    start("another-pass", "prod");
    assertEquals(1, accounts.count());
    assertEquals(changed, accounts.findByEmail(EMAIL).orElseThrow().getHash());
    assertTrue(encoder.matches("changed-pass", changed));
  }

  @Test
  void existingAdminWithDifferentEmailIsKept() {
    accounts.save(new Account(null, "existing@example.org", "existing-hash", "ADMIN"));
    start(null, "prod");
    assertEquals(1, accounts.count());
    assertFalse(accounts.existsByEmail(EMAIL));
  }

  @Test
  void neverPromotesAnExistingCustomer() {
    auth.register(new RegisterRequest("ADMIN@gmail.com", "customer-pass"));
    start(null, "local");
    Account customer = accounts.findByEmail(EMAIL).orElseThrow();
    assertEquals("CUSTOMER", customer.getRole());
    assertTrue(encoder.matches("customer-pass", customer.getHash()));
    assertEquals(1, accounts.count());
  }

  @Test
  void productionUsesEnvironmentSecret() {
    start("production-test-pass", "prod");
    assertTrue(
        encoder.matches(
            "production-test-pass", accounts.findByEmail(EMAIL).orElseThrow().getHash()));
  }

  @ParameterizedTest
  @NullAndEmptySource
  @ValueSource(strings = {"        ", "short", "12345678"})
  void productionRejectsUnsafeConfiguration(String password) {
    assertThrows(IllegalStateException.class, () -> start(password, "prod"));
    assertEquals(0, accounts.count());
  }

  @Test
  void localCannotOverrideProductionProfile() {
    assertThrows(IllegalStateException.class, () -> start(null, "local", "production"));
  }
}
