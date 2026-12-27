package vn.hotel.hotel.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.math.BigDecimal;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import vn.hotel.hotel.dto.request.RoomTypeCreateRequest;
import vn.hotel.hotel.entity.RoomType;
import vn.hotel.hotel.mapper.RoomTypeMapperImpl;
import vn.hotel.hotel.repository.RoomRepository;
import vn.hotel.hotel.repository.RoomTypeRepository;
import vn.hotel.hotel.service.impl.RoomTypeServiceImpl;
import vn.hotel.shared.exception.BusinessException;
import vn.hotel.shared.exception.DuplicateResourceException;

class RoomTypeServiceImplTest {
  private final RoomTypeRepository types = mock(RoomTypeRepository.class);
  private final RoomRepository rooms = mock(RoomRepository.class);
  private final RoomTypeService service =
      new RoomTypeServiceImpl(types, rooms, new RoomTypeMapperImpl());
  private final Jwt admin =
      Jwt.withTokenValue("admin").header("alg", "none").subject("1").claim("role", "ADMIN").build();

  @Test
  void checksNormalizedNameBeforeInsert() {
    var request = new RoomTypeCreateRequest("  Suite ", 2, BigDecimal.TEN, null, null);
    when(types.existsByName("SUITE")).thenReturn(true);

    assertThrows(DuplicateResourceException.class, () -> service.create(admin, request));
    verify(types, never()).saveAndFlush(any());
  }

  @Test
  void refusesDeletionWithoutChangingTheType() {
    var type = new RoomType();
    when(types.findLockedByIdAndDeletedFalse(1L)).thenReturn(Optional.of(type));
    when(rooms.existsByRoomTypeIdAndDeletedFalse(1L)).thenReturn(true);

    assertThrows(BusinessException.class, () -> service.delete(admin, 1L));
    assertFalse(type.isDeleted());
    assertNull(type.getDeletedAt());
  }
}
