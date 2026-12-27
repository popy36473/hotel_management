package vn.hotel.identity.service.impl;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.UNAUTHORIZED;
import static vn.hotel.shared.Guard.require;
import static vn.hotel.shared.Guard.userId;

import java.time.OffsetDateTime;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.identity.dto.request.ChangePasswordRequest;
import vn.hotel.identity.dto.request.LoginRequest;
import vn.hotel.identity.dto.request.RegisterRequest;
import vn.hotel.identity.dto.response.JWTResponse;
import vn.hotel.identity.dto.response.UserResponse;
import vn.hotel.identity.entity.Account;
import vn.hotel.identity.entity.RefreshToken;
import vn.hotel.identity.mapper.AccountMapper;
import vn.hotel.identity.repository.AccountRepository;
import vn.hotel.identity.repository.RefreshTokenRepository;
import vn.hotel.identity.security.TokenProvider;
import vn.hotel.identity.service.AuthService;
import vn.hotel.shared.Event;
import vn.hotel.shared.Events;
import vn.hotel.shared.dto.response.PageResponse;
import vn.hotel.shared.exception.BusinessException;
import vn.hotel.shared.exception.DuplicateResourceException;
import vn.hotel.shared.exception.ResourceNotFoundException;

@Service
@Transactional
@RequiredArgsConstructor
@Slf4j
public class AuthServiceImpl implements AuthService {
  private static final String ADMIN_EMAIL = "admin@gmail.com";
  private static final String LOCAL_ADMIN_PASSWORD = "12345678";

  private final AccountRepository accounts;
  private final RefreshTokenRepository sessions;
  private final AccountMapper mapper;
  private final PasswordEncoder passwords;
  private final TokenProvider tokens;
  private final Events events;

  @Override
  @Transactional(readOnly = true)
  public PageResponse<UserResponse> listUsers(
      Jwt user, String email, String role, int page, int size, String sort) {
    require("ADMIN".equals(user.getClaimAsString("role")));
    Pageable pageable = userPage(page, size, sort);
    Specification<Account> filter = (root, query, cb) -> cb.isFalse(root.get("deleted"));

    if (email != null && !email.isBlank()) {
      String keyword = email.strip().toLowerCase(Locale.ROOT);
      // Treat '%' and '_' in email addresses as literal characters.
      filter =
          filter.and(
              (root, query, cb) -> cb.gt(cb.locate(cb.lower(root.get("email")), keyword), 0));
    }
    if (role != null && !role.isBlank()) {
      String value = role.strip().toUpperCase(Locale.ROOT);
      if (!Set.of("ADMIN", "RECEPTIONIST", "CUSTOMER").contains(value)) {
        throw new IllegalArgumentException("Vai trò không hợp lệ");
      }
      filter = filter.and((root, query, cb) -> cb.equal(root.get("role"), value));
    }

    var result = accounts.findAll(filter, pageable).map(mapper::toResponse);
    return new PageResponse<>(
        result.getContent(),
        result.getNumber(),
        result.getSize(),
        result.getTotalElements(),
        result.getTotalPages(),
        result.isLast());
  }

  private Pageable userPage(int page, int size, String sort) {
    if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE) {
      throw new IllegalArgumentException("Tham số phân trang không hợp lệ");
    }
    Sort.Direction direction =
        switch (sort.toLowerCase(Locale.ROOT)) {
          case "id,asc", "id" -> Sort.Direction.ASC;
          case "id,desc" -> Sort.Direction.DESC;
          default -> throw new IllegalArgumentException("Chỉ hỗ trợ sắp xếp theo ID");
        };
    return PageRequest.of(page, size, direction, "id");
  }

  @Override
  public Long register(RegisterRequest credentials) {
    return create(credentials, "CUSTOMER");
  }

  @Override
  public Long receptionist(Jwt user, RegisterRequest credentials) {
    require("ADMIN".equals(user.getClaimAsString("role")));
    return create(credentials, "RECEPTIONIST");
  }

  private Long create(RegisterRequest input, String role) {
    String email = input.email().toLowerCase(Locale.ROOT);
    if (accounts.existsByEmailIgnoreCase(email)) {
      throw new DuplicateResourceException("Email đã tồn tại");
    }
    Account account =
        accounts.saveAndFlush(new Account(null, email, passwords.encode(input.password()), role));
    Long id = account.getId();
    events.send("user.registered", Event.of(id.toString(), id, 0, 0, false));
    return id;
  }

  @Override
  public JWTResponse login(LoginRequest input) {
    Account account =
        accounts
            .findLockedByEmailAndDeletedFalse(input.email().toLowerCase(Locale.ROOT))
            .orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED));
    if (!passwords.matches(input.password(), account.getHash()))
      throw new ResponseStatusException(UNAUTHORIZED);
    return issue(account);
  }

  private JWTResponse issue(Account account) {
    String refresh = UUID.randomUUID().toString() + UUID.randomUUID();
    sessions.save(
        new RefreshToken(
            tokens.digest(refresh), account.getId(), OffsetDateTime.now().plusDays(7)));
    return mapper.toJwt(account, tokens.access(account), refresh);
  }

  @Override
  public JWTResponse refresh(String refreshToken) {
    String digest = tokens.digest(refreshToken);
    Long id =
        sessions
            .findUserIdByDigest(digest)
            .orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED));
    // Lock the account before the session, as in deleteUser and change.
    Account account = lockActiveAccount(id);
    RefreshToken session =
        sessions
            .findByDigestAndExpiresAfter(digest, OffsetDateTime.now())
            .orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED));
    sessions.delete(session);
    return issue(account);
  }

  private Account lockActiveAccount(Long id) {
    return accounts
        .findLockedById(id)
        .filter(account -> !account.isDeleted())
        .orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED));
  }

  @Override
  public void logout(Long id) {
    sessions.deleteByUserId(id);
  }

  @Transactional(readOnly = true)
  @Override
  public UserResponse me(Long id) {
    return findUser(id);
  }

  @Override
  @Transactional(readOnly = true)
  public UserResponse getUserById(Jwt user, Long id) {
    validateAdminRequest(user, id);
    return findUser(id);
  }

  @Override
  @Transactional
  public void deleteUser(Jwt user, Long id) {
    validateAdminRequest(user, id);
    require(!id.equals(userId(user)));
    Account account =
        accounts
            .findLockedById(id)
            .filter(target -> !target.isDeleted())
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản"));
    require("CUSTOMER".equals(account.getRole()) || "RECEPTIONIST".equals(account.getRole()));
    account.softDelete();
    logout(id);
  }

  private void validateAdminRequest(Jwt user, Long id) {
    require("ADMIN".equals(user.getClaimAsString("role")));
    if (id == null || id <= 0) {
      throw new IllegalArgumentException("ID tài khoản phải là số nguyên dương");
    }
  }

  private UserResponse findUser(Long id) {
    return mapper.toResponse(
        accounts
            .findById(id)
            .filter(account -> !account.isDeleted())
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản")));
  }

  @Override
  public void change(Long id, ChangePasswordRequest input) {
    Account account = lockActiveAccount(id);
    if (!passwords.matches(input.oldPassword(), account.getHash())) {
      throw new BusinessException(BAD_REQUEST, "Mật khẩu hiện tại không chính xác");
    }
    if (passwords.matches(input.newPassword(), account.getHash())) {
      throw new BusinessException(BAD_REQUEST, "Mật khẩu mới phải khác mật khẩu hiện tại");
    }
    account.setHash(passwords.encode(input.newPassword()));
    logout(id);
  }

  @Override
  public void bootstrap(String password, boolean local) {
    if (accounts.existsByRole("ADMIN")) return;
    if (accounts.existsByEmailIgnoreCase(ADMIN_EMAIL)) {
      log.warn("Không tạo ADMIN vì email khởi tạo đã thuộc tài khoản khác.");
      return;
    }
    if (local && (password == null || password.isBlank())) {
      password = LOCAL_ADMIN_PASSWORD;
    }
    if (password == null
        || password.isBlank()
        || password.length() < 8
        || password.length() > 64
        || (!local && LOCAL_ADMIN_PASSWORD.equals(password))) {
      throw new IllegalStateException(
          "Cần đặt HOTEL_ADMIN_PASSWORD từ 8 đến 64 ký tự để tạo ADMIN. "
              + "Ngoài local không được dùng mật khẩu mặc định.");
    }
    create(new RegisterRequest(ADMIN_EMAIL, password), "ADMIN");
  }
}
