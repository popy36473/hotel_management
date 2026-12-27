package vn.hotel.identity;

import static org.hamcrest.Matchers.aMapWithSize;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.nimbusds.jose.jwk.RSAKey;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.identity.config.AdminBootstrap;
import vn.hotel.identity.dto.request.LoginRequest;
import vn.hotel.identity.entity.Account;
import vn.hotel.identity.repository.AccountRepository;
import vn.hotel.identity.repository.RefreshTokenRepository;
import vn.hotel.identity.security.TokenProvider;
import vn.hotel.identity.service.AuthService;

@SpringBootTest(
    properties = {
      "eureka.client.enabled=false",
      "spring.cloud.discovery.enabled=false",
      "spring.datasource.url=jdbc:h2:mem:users_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
      "spring.kafka.bootstrap-servers=127.0.0.1:1"
    })
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Transactional
class UserListApiTest {
  @TestConfiguration
  static class LocalKeys {
    @Bean
    JwtDecoder decoder(RSAKey key) throws com.nimbusds.jose.JOSEException {
      return NimbusJwtDecoder.withPublicKey(key.toRSAPublicKey()).build();
    }
  }

  @MockitoBean private AdminBootstrap bootstrap;
  @Autowired private MockMvc mvc;
  @Autowired private AccountRepository accounts;
  @Autowired private TokenProvider tokens;
  @Autowired private AuthService auth;
  @Autowired private PasswordEncoder encoder;
  @Autowired private RefreshTokenRepository sessions;
  @Autowired private jakarta.persistence.EntityManager entityManager;
  private String admin;

  @BeforeEach
  void setUp() {
    Account account = save("admin@example.org", "ADMIN");
    admin = "Bearer " + tokens.access(account);
    save("desk@example.org", "RECEPTIONIST");
    save("anna@example.org", "CUSTOMER");
    save("anna_two@example.org", "CUSTOMER");
  }

  private Account save(String email, String role) {
    return accounts.save(new Account(null, email, "private-hash", role));
  }

  private ResultActions changePassword(String bearer, String current, String next)
      throws Exception {
    return mvc.perform(
        put("/api/auth/change-password")
            .header("Authorization", bearer)
            .contentType(MediaType.APPLICATION_JSON)
            .content(
                """
                {"oldPassword":"%s","newPassword":"%s"}
                """
                    .formatted(current, next)));
  }

  @ParameterizedTest
  @CsvSource({
    "incorrect,new-pass,Mật khẩu hiện tại không chính xác",
    "old-pass,old-pass,Mật khẩu mới phải khác mật khẩu hiện tại"
  })
  void passwordBusinessErrorsReturn400AndKeepSession(String current, String next, String message)
      throws Exception {
    Account account = accounts.findByEmail("anna@example.org").orElseThrow();
    account.setHash(encoder.encode("old-pass"));
    var login = auth.login(new LoginRequest(account.getEmail(), "old-pass"));
    changePassword("Bearer " + login.getAccessToken(), current, next)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.success").value(false))
        .andExpect(jsonPath("$.status").value("BAD_REQUEST"))
        .andExpect(jsonPath("$.message").value(message));
    assertTrue(sessions.existsById(tokens.digest(login.getRefreshToken())));
  }

  @ParameterizedTest
  @CsvSource({
    "'',new-pass,oldPassword",
    "'   ',new-pass,oldPassword",
    "old-pass,'',newPassword",
    "old-pass,'        ',newPassword",
    "old-pass,1234567,newPassword"
  })
  void passwordValidationReturnsFieldErrors(String current, String next, String field)
      throws Exception {
    changePassword(admin, current, next)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors." + field).isNotEmpty());
  }

  @ParameterizedTest
  @ValueSource(strings = {"admin@example.org", "desk@example.org", "anna@example.org"})
  void eachRoleCanChangeOwnPasswordAndRevokeOnlyItsSessions(String email) throws Exception {
    Account account = accounts.findByEmail(email).orElseThrow();
    account.setHash(encoder.encode("old-pass"));
    var credentials = new LoginRequest(email, "old-pass");
    var first = auth.login(credentials);
    var second = auth.login(credentials);
    Account other = accounts.findByEmail("anna_two@example.org").orElseThrow();
    other.setHash(encoder.encode("other-pass"));
    var otherLogin = auth.login(new LoginRequest(other.getEmail(), "other-pass"));

    changePassword("Bearer " + first.getAccessToken(), "old-pass", "new-pass")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true));
    entityManager.flush();
    entityManager.clear();
    assertTrue(
        encoder.matches("new-pass", accounts.findById(account.getId()).orElseThrow().getHash()));
    assertFalse(sessions.existsById(tokens.digest(first.getRefreshToken())));
    assertFalse(sessions.existsById(tokens.digest(second.getRefreshToken())));
    assertTrue(sessions.existsById(tokens.digest(otherLogin.getRefreshToken())));
  }

  @Test
  void invalidJwtStillReturns401OnPasswordChange() throws Exception {
    changePassword("Bearer invalid", "old-pass", "new-pass")
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.status").value("UNAUTHORIZED"));
  }

  private ResultActions list(String query) throws Exception {
    return mvc.perform(get("/api/users" + query).header("Authorization", admin));
  }

  private ResultActions deleteAsAdmin(Object id) throws Exception {
    return mvc.perform(delete("/api/users/{id}", id).header("Authorization", admin));
  }

  @ParameterizedTest
  @ValueSource(strings = {"desk@example.org", "anna@example.org"})
  void softDeleteHidesAccountAndRejectsRepeatedDeletion(String email) throws Exception {
    Long id = accounts.findByEmail(email).orElseThrow().getId();
    deleteAsAdmin(id).andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true));
    entityManager.flush();
    entityManager.clear();
    Account deleted = accounts.findById(id).orElseThrow();
    assertTrue(deleted.isDeleted());
    assertNotNull(deleted.getDeletedAt());
    assertEquals(4, accounts.count());
    list("?size=3")
        .andExpect(jsonPath("$.data.totalElements").value(3))
        .andExpect(jsonPath("$.data.totalPages").value(1))
        .andExpect(jsonPath("$.data.content", hasSize(3)));
    list("?email=" + email).andExpect(jsonPath("$.data.content", hasSize(0)));
    mvc.perform(get("/api/users/{id}", id).header("Authorization", admin))
        .andExpect(status().isNotFound());
    deleteAsAdmin(id).andExpect(status().isNotFound());
  }

  @Test
  void deletionBlocksLoginAndEmailReuseAndRevokesAllSessions() throws Exception {
    Account target = accounts.findByEmail("anna@example.org").orElseThrow();
    target.setHash(encoder.encode("customer-pass"));
    var request = new LoginRequest(target.getEmail(), "customer-pass");
    var first = auth.login(request);
    var second = auth.login(request);
    assertEquals(2, sessions.count());
    deleteAsAdmin(target.getId()).andExpect(status().isOk());
    assertEquals(0, sessions.count());
    for (String token : new String[] {first.getRefreshToken(), second.getRefreshToken()}) {
      mvc.perform(
              post("/api/auth/refresh")
                  .contentType(MediaType.APPLICATION_JSON)
                  .content("{\"refreshToken\":\"" + token + "\"}"))
          .andExpect(status().isUnauthorized());
    }
    String body =
        """
        {"email":"ANNA@example.org","password":"customer-pass"}
        """;
    mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isUnauthorized());
    mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isConflict());
    mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + first.getAccessToken()))
        .andExpect(status().isNotFound());
  }

  @Test
  void deletionRequiresAuthenticationAndValidExistingTarget() throws Exception {
    mvc.perform(delete("/api/users/2")).andExpect(status().isUnauthorized());
    for (String id : new String[] {"0", "-1", "abc"}) {
      deleteAsAdmin(id).andExpect(status().isBadRequest());
    }
    deleteAsAdmin(Long.MAX_VALUE).andExpect(status().isNotFound());
    deleteAsAdmin(accounts.findByEmail("admin@example.org").orElseThrow().getId())
        .andExpect(status().isForbidden());
    deleteAsAdmin(save("second@example.org", "ADMIN").getId()).andExpect(status().isForbidden());
  }

  @ParameterizedTest
  @ValueSource(strings = {"desk@example.org", "anna@example.org"})
  void nonAdminCannotDeleteAnotherCustomer(String email) throws Exception {
    String token = tokens.access(accounts.findByEmail(email).orElseThrow());
    Long id = accounts.findByEmail("anna_two@example.org").orElseThrow().getId();
    mvc.perform(delete("/api/users/{id}", id).header("Authorization", "Bearer " + token))
        .andExpect(status().isForbidden());
    assertFalse(accounts.findById(id).orElseThrow().isDeleted());
  }

  @Test
  void adminCanReadAnotherAccountWithoutSecrets() throws Exception {
    Account target = accounts.findByEmail("anna@example.org").orElseThrow();
    mvc.perform(get("/api/users/{id}", target.getId()).header("Authorization", admin))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true))
        .andExpect(jsonPath("$.status").value("OK"))
        .andExpect(jsonPath("$.data", aMapWithSize(3)))
        .andExpect(jsonPath("$.data.id").value(equalTo(target.getId()), Long.class))
        .andExpect(jsonPath("$.data.email").value(target.getEmail()))
        .andExpect(jsonPath("$.data.role").value("CUSTOMER"))
        .andExpect(jsonPath("$.data.hash").doesNotExist())
        .andExpect(jsonPath("$.data.password").doesNotExist())
        .andExpect(jsonPath("$.data.refreshToken").doesNotExist());
  }

  @ParameterizedTest
  @ValueSource(strings = {"0", "-1", "abc", "1.5", "9223372036854775808"})
  void invalidAccountId(String id) throws Exception {
    mvc.perform(get("/api/users/{id}", id).header("Authorization", admin))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.status").value("BAD_REQUEST"));
  }

  @Test
  void missingAccount() throws Exception {
    mvc.perform(get("/api/users/{id}", Long.MAX_VALUE).header("Authorization", admin))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.status").value("NOT_FOUND"))
        .andExpect(jsonPath("$.message").value("Không tìm thấy tài khoản"));
  }

  @Test
  void anonymousCannotReadAccount() throws Exception {
    mvc.perform(get("/api/users/2"))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.status").value("UNAUTHORIZED"));
  }

  @ParameterizedTest
  @ValueSource(strings = {"desk@example.org", "anna@example.org"})
  void nonAdminsCannotEvenReadTheirOwnAccountById(String email) throws Exception {
    Account account = accounts.findByEmail(email).orElseThrow();
    mvc.perform(
            get("/api/users/{id}", account.getId())
                .header("Authorization", "Bearer " + tokens.access(account)))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.status").value("FORBIDDEN"));
  }

  @Test
  void defaultPageOnlyExposesPublicFieldsInDescendingOrder() throws Exception {
    list("")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true))
        .andExpect(jsonPath("$.status").value("OK"))
        .andExpect(jsonPath("$.data.page").value(0))
        .andExpect(jsonPath("$.data.size").value(10))
        .andExpect(jsonPath("$.data.totalElements").value(4))
        .andExpect(jsonPath("$.data.totalPages").value(1))
        .andExpect(jsonPath("$.data.last").value(true))
        .andExpect(
            jsonPath(
                "$.data.content[*].email",
                contains(
                    "anna_two@example.org",
                    "anna@example.org",
                    "desk@example.org",
                    "admin@example.org")))
        .andExpect(jsonPath("$.data.content[0].id").isNumber())
        .andExpect(jsonPath("$.data.content[0].role").value("CUSTOMER"))
        .andExpect(jsonPath("$.data.content[*].hash").doesNotExist())
        .andExpect(jsonPath("$.data.content[*].password").doesNotExist())
        .andExpect(jsonPath("$.data.content[*].passwordHash").doesNotExist())
        .andExpect(jsonPath("$.data.content[*].refreshToken").doesNotExist());
  }

  @Test
  void pageAndAscendingSort() throws Exception {
    list("?page=1&size=1&sort=id,asc")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.page").value(1))
        .andExpect(jsonPath("$.data.size").value(1))
        .andExpect(jsonPath("$.data.totalPages").value(4))
        .andExpect(jsonPath("$.data.last").value(false))
        .andExpect(jsonPath("$.data.content[*].email", contains("desk@example.org")));
  }

  @Test
  void emailIsCaseInsensitiveAndLiteral() throws Exception {
    list("?email=AnNa").andExpect(jsonPath("$.data.totalElements").value(2));
    list("?email=anna_").andExpect(jsonPath("$.data.totalElements").value(1));
  }

  @Test
  void filtersApplyBeforePagination() throws Exception {
    list("?role=RECEPTIONIST")
        .andExpect(jsonPath("$.data.content[*].email", contains("desk@example.org")));
    list("?role=CUSTOMER&email=EXAMPLE&size=1")
        .andExpect(jsonPath("$.data.content", hasSize(1)))
        .andExpect(jsonPath("$.data.totalElements").value(2))
        .andExpect(jsonPath("$.data.totalPages").value(2));
  }

  @Test
  void noMatchesReturnAnEmptyPage() throws Exception {
    list("?role=ADMIN&email=anna&size=100")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.content", hasSize(0)))
        .andExpect(jsonPath("$.data.totalElements").value(0))
        .andExpect(jsonPath("$.data.totalPages").value(0))
        .andExpect(jsonPath("$.data.last").value(true));
  }

  @Test
  void anonymousIsUnauthorized() throws Exception {
    mvc.perform(get("/api/users")).andExpect(status().isUnauthorized());
  }

  @ParameterizedTest
  @ValueSource(strings = {"desk@example.org", "anna@example.org"})
  void nonAdminsAreForbidden(String email) throws Exception {
    String token = tokens.access(accounts.findByEmail(email).orElseThrow());
    mvc.perform(get("/api/users").header("Authorization", "Bearer " + token))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.status").value("FORBIDDEN"));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "page=-1",
        "page=abc",
        "size=0",
        "size=101",
        "size=abc",
        "page=2147483647&size=100",
        "sort=hash,asc",
        "sort=id,invalid",
        "role=UNKNOWN"
      })
  void invalidQueryReturnsBadRequest(String query) throws Exception {
    list("?" + query)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.status").value("BAD_REQUEST"));
  }
}
