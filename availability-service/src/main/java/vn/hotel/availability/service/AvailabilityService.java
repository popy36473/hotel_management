package vn.hotel.availability.service;

import java.time.LocalDate;
import java.util.List;
import vn.hotel.availability.dto.response.RoomResponse;
import vn.hotel.shared.Stay;

public interface AvailabilityService {
  List<RoomResponse> search(LocalDate arrival, LocalDate departure, int capacity, String type);

  void hold(String id, Stay stay);

  void confirm(String id);

  void release(String id);

  void expire();
}
