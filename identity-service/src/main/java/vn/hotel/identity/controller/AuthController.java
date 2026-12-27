package vn.hotel.identity.controller;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.Valid;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import vn.hotel.identity.dto.request.ChangePasswordRequest;
import vn.hotel.identity.dto.request.LoginRequest;
import vn.hotel.identity.dto.request.RefreshTokenRequest;
import vn.hotel.identity.dto.request.RegisterRequest;
import vn.hotel.identity.dto.response.JWTResponse;
import vn.hotel.identity.dto.response.UserResponse;
import vn.hotel.identity.service.AuthService;
import vn.hotel.shared.Guard;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequiredArgsConstructor
public class AuthController {
  private final AuthService service;

  @PostMapping("/api/auth/register")
  public ResponseEntity<ApiResponse<Map<String, Long>>> register(
      @Valid @RequestBody RegisterRequest input) {
    return ApiResponse.success(CREATED, Map.of("id", service.register(input)));
  }

  @PostMapping("/api/auth/login")
  public ResponseEntity<ApiResponse<JWTResponse>> login(@Valid @RequestBody LoginRequest input) {
    return ApiResponse.success(OK, service.login(input));
  }

  @PostMapping("/api/auth/refresh")
  public ResponseEntity<ApiResponse<JWTResponse>> refresh(
      @Valid @RequestBody RefreshTokenRequest input) {
    return ApiResponse.success(OK, service.refresh(input.refreshToken()));
  }

  @PostMapping("/api/auth/logout")
  public ResponseEntity<ApiResponse<Void>> logout(@AuthenticationPrincipal Jwt user) {
    service.logout(Guard.userId(user));
    return ApiResponse.success(OK, null);
  }

  @GetMapping("/api/auth/me")
  public ResponseEntity<ApiResponse<UserResponse>> me(@AuthenticationPrincipal Jwt user) {
    return ApiResponse.success(OK, service.me(Guard.userId(user)));
  }

  @PutMapping("/api/auth/change-password")
  public ResponseEntity<ApiResponse<Void>> change(
      @AuthenticationPrincipal Jwt user, @Valid @RequestBody ChangePasswordRequest input) {
    service.change(Guard.userId(user), input);
    return ApiResponse.success(OK, null);
  }
}
