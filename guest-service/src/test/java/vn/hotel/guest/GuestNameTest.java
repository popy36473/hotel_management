package vn.hotel.guest;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.hotel.guest.controller.GuestController;
import vn.hotel.guest.dto.response.GuestResponse;
import vn.hotel.guest.mapper.GuestMapperImpl;
import vn.hotel.guest.repository.GuestRepository;
import vn.hotel.guest.service.impl.GuestServiceImpl;

@DataJpaTest(properties = "spring.datasource.url=jdbc:h2:mem:guestnames;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class GuestNameTest {
  @Autowired GuestRepository guests;
  @Autowired JdbcTemplate db;

  @Test
  void contactsIncludeOnlyRequestedProfilesAndPreservePhoneFormatting() {
    db.update("insert into guests(id, full_name, phone) values (1,'Nguyễn An','0900 000 001'),(2,'B','123')");
    var service = new GuestServiceImpl(guests, new GuestMapperImpl(), null);
    assertEquals(List.of(new GuestResponse(1L, "Nguyễn An", "0900 000 001")),
        service.contacts(Set.of(1L, 3L)));
    assertThrows(IllegalArgumentException.class, () -> service.contacts(Set.of()));
    assertThrows(IllegalArgumentException.class, () -> service.contacts(Set.of(-1L)));
  }

  @Test
  void deskProjectionExcludesPhoneAndUnrequestedGuests() {
    db.update("insert into guests(id, full_name, phone) values (1,'A','123'),(2,'B',null),(3,null,null)");
    var controller = new GuestController(null, guests);
    assertEquals(Map.of(1L, "A"), controller.names(Set.of(1L, 3L)));
    assertThrows(IllegalArgumentException.class, () -> controller.names(Set.of()));
    assertThrows(IllegalArgumentException.class,
        () -> controller.names(Set.of(1L,2L,3L,4L,5L,6L,7L,8L,9L,10L,11L)));
  }
}
