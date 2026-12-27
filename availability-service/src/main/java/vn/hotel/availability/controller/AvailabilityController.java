package vn.hotel.availability.controller;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.hotel.availability.dto.response.RoomResponse;
import vn.hotel.availability.service.AvailabilityService;
import vn.hotel.shared.Stay;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequiredArgsConstructor
public class AvailabilityController {
  private final AvailabilityService service;

  @GetMapping("/api/availability/search")
  public ResponseEntity<ApiResponse<List<RoomResponse>>> search(
      @RequestParam LocalDate arrival,
      @RequestParam LocalDate departure,
      @RequestParam(defaultValue = "1") int capacity,
      @RequestParam(required = false) String type) {
    return ApiResponse.success(OK, service.search(arrival, departure, capacity, type));
  }

  @PutMapping("/internal/holds/{id}")
  public void hold(@PathVariable String id, @Valid @RequestBody Stay stay) {
    service.hold(id, stay);
  }

  @PostMapping("/internal/holds/{id}/confirm")
  public void confirm(@PathVariable String id) {
    service.confirm(id);
  }

  @DeleteMapping("/internal/holds/{id}")
  public void release(@PathVariable String id) {
    service.release(id);
  }
}
