package vn.hotel.booking;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.booking.client.GuestClient;
import vn.hotel.booking.controller.BookingGuestController;
import vn.hotel.booking.dto.response.GuestContact;
import vn.hotel.booking.repository.BookingRepository;
import vn.hotel.shared.Guard;
import vn.hotel.shared.exception.GlobalExceptionHandler;

@WebMvcTest
@ContextConfiguration(classes = {BookingGuestController.class, Guard.class, GlobalExceptionHandler.class})
class BookingGuestApiTest {
  private static final String URL = "/api/bookings/guest-contacts";
  private final String id = UUID.randomUUID().toString();
  @Autowired MockMvc mvc;
  @MockitoBean JwtDecoder jwt;
  @MockitoBean BookingRepository bookings;
  @MockitoBean GuestClient guests;

  private String bearer(String role) {
    when(jwt.decode(role)).thenReturn(Jwt.withTokenValue(role).subject("12").header("alg", "none")
        .claim("role", role).build());
    return "Bearer " + role;
  }

  @Test
  void readsOnlyGuestsOfTheRequestedBookingsForStaff() throws Exception {
    var other = UUID.randomUUID().toString();
    when(bookings.customerIdsForBookings(List.of(id, other))).thenReturn(Set.of(5L));
    when(guests.contacts(Set.of(5L))).thenReturn(List.of(new GuestContact(5L, "Nguyễn An", "0900000001")));
    for (var role : List.of("ADMIN", "RECEPTIONIST")) {
      mvc.perform(get(URL).param("ids", id + "," + other).header("Authorization", bearer(role)))
          .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1))
          .andExpect(jsonPath("$.data[0].id").value(5))
          .andExpect(jsonPath("$.data[0].full_name").value("Nguyễn An"))
          .andExpect(jsonPath("$.data[0].phone").value("0900000001"));
    }
  }

  @Test
  void rejectsCustomersRawAccountIdsAndOversizedBatchesBeforeLookup() throws Exception {
    mvc.perform(get(URL).param("ids", id)).andExpect(status().isUnauthorized());
    mvc.perform(get(URL).param("ids", id).header("Authorization", bearer("CUSTOMER")))
        .andExpect(status().isForbidden());
    for (var invalid : List.of("12", "", (id + ",").repeat(50) + id)) {
      mvc.perform(get(URL).param("ids", invalid).header("Authorization", bearer("RECEPTIONIST")))
          .andExpect(status().isBadRequest());
    }
    verifyNoInteractions(bookings, guests);
  }

  @Test
  void unknownStaysNeverTriggerContactLookup() throws Exception {
    when(bookings.customerIdsForBookings(List.of(id))).thenReturn(Set.of());
    mvc.perform(get(URL).param("ids", id).header("Authorization", bearer("ADMIN")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty());
    verifyNoInteractions(guests);
  }

  @Test
  void mismatchedContactsAndInternalFailuresDoNotLeakDataOrLogOutStaff() throws Exception {
    when(bookings.customerIdsForBookings(List.of(id))).thenReturn(Set.of(5L));
    when(guests.contacts(Set.of(5L))).thenReturn(List.of(new GuestContact(99L, "Other", "123")))
        .thenThrow(new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    for (int i = 0; i < 2; i++) {
      mvc.perform(get(URL).param("ids", id).header("Authorization", bearer("RECEPTIONIST")))
          .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.data").doesNotExist());
    }
  }
}
