package vn.hotel.guest.controller;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import vn.hotel.guest.dto.request.ProfileRequest;
import vn.hotel.guest.dto.response.GuestResponse;
import vn.hotel.guest.repository.GuestRepository;
import vn.hotel.guest.service.GuestService;
import vn.hotel.shared.Guard;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequiredArgsConstructor
public class GuestController {
  private final GuestService service;
  private final GuestRepository guests;

  @PostMapping("/internal/guests/contacts")
  public List<GuestResponse> contacts(@RequestBody Set<Long> ids) {
    return service.contacts(ids);
  }

  @PostMapping("/internal/analytics/guest-names")
  public Map<Long, String> names(@RequestBody Set<Long> ids) {
    if (ids.isEmpty() || ids.size() > 10 || ids.stream().anyMatch(id -> id == null || id < 1))
      throw new IllegalArgumentException();
    return guests.names(ids).stream().collect(Collectors.toMap(
        GuestRepository.GuestName::getId, GuestRepository.GuestName::getFullName));
  }

  @GetMapping("/api/guests/me")
  public ResponseEntity<ApiResponse<GuestResponse>> profile(@AuthenticationPrincipal Jwt user) {
    return ApiResponse.success(OK, service.profile(Guard.userId(user)));
  }

  @PutMapping("/api/guests/me")
  public ResponseEntity<ApiResponse<Void>> edit(
      @AuthenticationPrincipal Jwt user, @Valid @RequestBody ProfileRequest profile) {
    service.edit(Guard.userId(user), profile);
    return ApiResponse.success(OK, null);
  }

  @GetMapping("/internal/guests/{id}")
  public boolean ready(@PathVariable Long id) {
    return service.ready(id);
  }
}
