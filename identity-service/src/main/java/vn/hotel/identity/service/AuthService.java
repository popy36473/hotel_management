package vn.hotel.identity.service;

import org.springframework.security.oauth2.jwt.Jwt;
import vn.hotel.identity.dto.request.ChangePasswordRequest;
import vn.hotel.identity.dto.request.LoginRequest;
import vn.hotel.identity.dto.request.RegisterRequest;
import vn.hotel.identity.dto.response.JWTResponse;
import vn.hotel.identity.dto.response.UserResponse;
import vn.hotel.shared.dto.response.PageResponse;

public interface AuthService {
  PageResponse<UserResponse> listUsers(
      Jwt user, String email, String role, int page, int size, String sort);

  UserResponse getUserById(Jwt user, Long id);

  void deleteUser(Jwt user, Long id);

  Long register(RegisterRequest credentials);

  Long receptionist(Jwt user, RegisterRequest credentials);

  JWTResponse login(LoginRequest input);

  JWTResponse refresh(String refreshToken);

  void logout(Long id);

  UserResponse me(Long id);

  void change(Long id, ChangePasswordRequest input);

  void bootstrap(String password, boolean local);
}
