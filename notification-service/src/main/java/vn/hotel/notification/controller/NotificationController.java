package vn.hotel.notification.controller;

import static org.springframework.http.HttpStatus.*;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.hotel.notification.dto.response.NoticeResponse;
import vn.hotel.notification.service.NotificationService;
import vn.hotel.shared.Guard;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequiredArgsConstructor
public class NotificationController {
  private final NotificationService service;

  @GetMapping("/api/notifications")
  public ResponseEntity<ApiResponse<List<NoticeResponse>>> list(@AuthenticationPrincipal Jwt jwt) {
    return ApiResponse.success(OK, service.list(Guard.userId(jwt)));
  }
}
