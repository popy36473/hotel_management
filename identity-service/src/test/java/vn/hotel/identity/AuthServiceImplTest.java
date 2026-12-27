package vn.hotel.identity;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.identity.dto.request.ChangePasswordRequest;
import vn.hotel.identity.dto.response.UserResponse;
import vn.hotel.identity.entity.Account;
import vn.hotel.identity.mapper.AccountMapper;
import vn.hotel.identity.repository.AccountRepository;
import vn.hotel.identity.repository.RefreshTokenRepository;
import vn.hotel.identity.service.impl.AuthServiceImpl;
import vn.hotel.shared.exception.BusinessException;

@ExtendWith(MockitoExtension.class)
class AuthServiceImplTest {
  @Mock private AccountRepository accounts;
  @Mock private RefreshTokenRepository sessions;
  @Mock private AccountMapper mapper;
  @Mock private PasswordEncoder passwords;
  @InjectMocks private AuthServiceImpl service;

  private Account accountForChange() {
    Account account = new Account(2L, "guest@example.org", "old-hash", "CUSTOMER");
    when(accounts.findLockedById(2L)).thenReturn(Optional.of(account));
    return account;
  }

  @Test
  void wrongCurrentPasswordDoesNotChangeHashOrSessions() {
    Account account = accountForChange();
    when(passwords.matches("incorrect", "old-hash")).thenReturn(false);
    var input = new ChangePasswordRequest("incorrect", "new-password");
    var error = assertThrows(BusinessException.class, () -> service.change(2L, input));
    assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
    assertEquals("Mật khẩu hiện tại không chính xác", error.getReason());
    assertEquals("old-hash", account.getHash());
    verify(passwords, never()).encode(any());
    verifyNoInteractions(sessions);
  }

  @Test
  void reusedPasswordDoesNotChangeHashOrSessions() {
    Account account = accountForChange();
    when(passwords.matches("old-password", "old-hash")).thenReturn(true);
    var input = new ChangePasswordRequest("old-password", "old-password");
    var error = assertThrows(BusinessException.class, () -> service.change(2L, input));
    assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
    assertEquals("Mật khẩu mới phải khác mật khẩu hiện tại", error.getReason());
    assertEquals("old-hash", account.getHash());
    verify(passwords, never()).encode(any());
    verifyNoInteractions(sessions);
  }

  @Test
  void successfulPasswordChangeEncodesAndRevokesSessions() {
    Account account = accountForChange();
    when(passwords.matches("old-password", "old-hash")).thenReturn(true);
    when(passwords.matches("new-password", "old-hash")).thenReturn(false);
    when(passwords.encode("new-password")).thenReturn("new-hash");
    service.change(2L, new ChangePasswordRequest("old-password", "new-password"));
    assertEquals("new-hash", account.getHash());
    verify(sessions).deleteByUserId(2L);
  }

  private Jwt user(String role) {
    return Jwt.withTokenValue("test")
        .header("alg", "none")
        .subject("1")
        .claim("role", role)
        .build();
  }

  @Test
  void looksUpRequestedIdInsteadOfAdminSubject() {
    Account target = new Account(2L, "guest@example.org", "private-hash", "CUSTOMER");
    UserResponse dto = new UserResponse(2L, target.getEmail(), target.getRole());
    when(accounts.findById(2L)).thenReturn(Optional.of(target));
    when(mapper.toResponse(target)).thenReturn(dto);

    assertSame(dto, service.getUserById(user("ADMIN"), 2L));
    verify(accounts).findById(2L);
  }

  @Test
  void rejectsNonAdminBeforeLookingUpAccount() {
    var error =
        assertThrows(
            ResponseStatusException.class, () -> service.getUserById(user("CUSTOMER"), 2L));
    assertEquals(403, error.getStatusCode().value());
    verifyNoInteractions(accounts, mapper);
  }

  @ParameterizedTest
  @ValueSource(strings = {"CUSTOMER", "RECEPTIONIST"})
  void adminSoftDeletesAndRevokesSessions(String role) {
    Account target = new Account(2L, "target@example.org", "hash", role);
    when(accounts.findLockedById(2L)).thenReturn(Optional.of(target));
    service.deleteUser(user("ADMIN"), 2L);
    assertTrue(target.isDeleted());
    assertNotNull(target.getDeletedAt());
    verify(sessions).deleteByUserId(2L);
    verify(accounts, never()).delete(target);
    verify(accounts, never()).deleteById(2L);
  }

  @ParameterizedTest
  @ValueSource(strings = {"CUSTOMER", "RECEPTIONIST"})
  void nonAdminCannotDelete(String role) {
    var error =
        assertThrows(ResponseStatusException.class, () -> service.deleteUser(user(role), 2L));
    assertEquals(403, error.getStatusCode().value());
    verifyNoInteractions(accounts, sessions);
  }

  @Test
  void cannotDeleteSelf() {
    var error =
        assertThrows(ResponseStatusException.class, () -> service.deleteUser(user("ADMIN"), 1L));
    assertEquals(403, error.getStatusCode().value());
    verifyNoInteractions(accounts, sessions);
  }

  @Test
  void cannotDeleteAnotherAdmin() {
    Account target = new Account(2L, "other@example.org", "hash", "ADMIN");
    when(accounts.findLockedById(2L)).thenReturn(Optional.of(target));
    var error =
        assertThrows(ResponseStatusException.class, () -> service.deleteUser(user("ADMIN"), 2L));
    assertEquals(403, error.getStatusCode().value());
    assertFalse(target.isDeleted());
    verifyNoInteractions(sessions);
  }
}
