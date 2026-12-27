package vn.hotel.identity.controller;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.Valid;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.hotel.identity.dto.request.RegisterRequest;
import vn.hotel.identity.dto.response.UserResponse;
import vn.hotel.identity.service.AuthService;
import vn.hotel.shared.dto.response.ApiResponse;
import vn.hotel.shared.dto.response.PageResponse;

@RestController
@RequiredArgsConstructor
public class UserController {
  private final AuthService service;

  @GetMapping("/api/users")
  public ResponseEntity<ApiResponse<PageResponse<UserResponse>>> list(
      @AuthenticationPrincipal Jwt user,
      @RequestParam(required = false) String email,
      @RequestParam(required = false) String role,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "10") int size,
      @RequestParam(defaultValue = "id,desc") String sort) {
    return ApiResponse.success(OK, service.listUsers(user, email, role, page, size, sort));
  }

  @GetMapping("/api/users/{id}")
  public ResponseEntity<ApiResponse<UserResponse>> getById(
      @AuthenticationPrincipal Jwt user, @PathVariable Long id) {
    return ApiResponse.success(OK, service.getUserById(user, id));
  }

  @DeleteMapping("/api/users/{id}")
  public ResponseEntity<ApiResponse<Void>> delete(
      @AuthenticationPrincipal Jwt user, @PathVariable Long id) {
    service.deleteUser(user, id);
    return ApiResponse.success(OK, null);
  }

  @PostMapping("/api/users/receptionists")
  public ResponseEntity<ApiResponse<Map<String, Long>>> create(
      @AuthenticationPrincipal Jwt user, @Valid @RequestBody RegisterRequest input) {
    return ApiResponse.success(CREATED, Map.of("id", service.receptionist(user, input)));
  }
}
