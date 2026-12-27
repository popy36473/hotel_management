package vn.hotel.guest.service.impl;

import static org.springframework.http.HttpStatus.CONFLICT;

import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.guest.dto.request.ProfileRequest;
import vn.hotel.guest.dto.response.GuestResponse;
import vn.hotel.guest.entity.Guest;
import vn.hotel.guest.mapper.GuestMapper;
import vn.hotel.guest.repository.GuestRepository;
import vn.hotel.guest.service.GuestService;
import vn.hotel.shared.Event;
import vn.hotel.shared.Events;

@Service
@Transactional
@RequiredArgsConstructor
public class GuestServiceImpl implements GuestService {
  private final GuestRepository guests;
  private final GuestMapper mapper;
  private final Events events;

  @Override
  public void register(Event event) {
    if (events.first(event) && !guests.existsById(event.owner()))
      guests.save(new Guest(event.owner(), null, null));
  }

  @Override
  public void edit(Long id, ProfileRequest profile) {
    Guest guest = guests.findById(id).orElseThrow(() -> new ResponseStatusException(CONFLICT));
    guest.setFullName(profile.fullName());
    guest.setPhone(profile.phone());
  }

  @Transactional(readOnly = true)
  @Override
  public GuestResponse profile(Long id) {
    return mapper.toResponse(guests.findById(id).orElseThrow());
  }

  @Transactional(readOnly = true)
  @Override
  public List<GuestResponse> contacts(Set<Long> ids) {
    if (ids.isEmpty() || ids.size() > 50 || ids.stream().anyMatch(id -> id == null || id < 1))
      throw new IllegalArgumentException();
    return guests.findAllById(ids).stream().map(mapper::toResponse).toList();
  }

  @Transactional(readOnly = true)
  @Override
  public boolean ready(Long id) {
    return guests.existsByIdAndFullNameIsNotNull(id);
  }
}
