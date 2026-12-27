package vn.hotel.guest.service;

import java.util.List;
import java.util.Set;
import vn.hotel.guest.dto.request.ProfileRequest;
import vn.hotel.guest.dto.response.GuestResponse;
import vn.hotel.shared.Event;

public interface GuestService {
  void register(Event event);

  void edit(Long id, ProfileRequest profile);

  GuestResponse profile(Long id);

  List<GuestResponse> contacts(Set<Long> ids);

  boolean ready(Long id);
}
