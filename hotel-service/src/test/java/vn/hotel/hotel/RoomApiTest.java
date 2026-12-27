package vn.hotel.hotel;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import vn.hotel.shared.exception.BusinessException;

class RoomApiTest extends RoomApiSupport {
  static final String DELUXE_AMENITIES =
      "WiFi, điều hòa, tivi, phòng tắm riêng, nước nóng, tủ lạnh, bàn làm việc, bồn tắm, ban công";
  static final String BODY =
      """
      {"roomNumber":"201","floor":2,"roomType":"DELUXE",
       "description":"Ban công"}
      """;

  MockHttpServletRequestBuilder statusRequest(String role, String state) {
    return as(patch(BASE + "/1/status"), role)
        .contentType("application/json")
        .content("{\"status\":\"" + state + "\"}");
  }

  @Test
  void dashboardRequiresAdminEvenThoughTheRoomCatalogueIsPublic() throws Exception {
    String today = vn.hotel.shared.AnalyticsRange.today().toString();
    String path = BASE + "/analytics/summary?from=" + today + "&to=" + today;
    mvc.perform(get(path)).andExpect(status().isUnauthorized());
    mvc.perform(as(get(path), "CUSTOMER")).andExpect(status().isForbidden());
    mvc.perform(as(get(path), "RECEPTIONIST")).andExpect(status().isForbidden());
    mvc.perform(admin(get(path))).andExpect(status().isOk())
        .andExpect(jsonPath("$.data.total").value(2))
        .andExpect(jsonPath("$.data.trackingSince").value(today))
        .andExpect(jsonPath("$.data.nights[0].available").value(2))
        .andExpect(jsonPath("$.data.nights[0].date").value(today));
    mvc.perform(admin(get(BASE + "/analytics/summary?from=2024-02-02&to=2024-02-01")))
        .andExpect(status().isBadRequest());
    mvc.perform(admin(get("/internal/analytics/active-rooms"))).andExpect(status().isForbidden());
  }

  @Test
  void createAndRejectDuplicate() throws Exception {
    mvc.perform(admin(post(BASE)).contentType("application/json").content(BODY))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.message").value("Thêm phòng thành công"))
        .andExpect(jsonPath("$.data.id").isNumber())
        .andExpect(jsonPath("$.data.roomNumber").value("201"))
        .andExpect(jsonPath("$.data.description").value("Ban công"))
        .andExpect(jsonPath("$.data.createdAt").isNotEmpty())
        .andExpect(jsonPath("$.data.updatedAt").isNotEmpty())
        .andExpect(jsonPath("$.data.status").value("ACTIVE"));
    mvc.perform(
            admin(post(BASE)).contentType("application/json").content(BODY.replace("201", " 201 ")))
        .andExpect(status().isConflict());
  }

  @ParameterizedTest
  @ValueSource(strings = {"101", "102"})
  void existingNumber(String number) throws Exception {
    mvc.perform(
            admin(post(BASE)).contentType("application/json").content(BODY.replace("201", number)))
        .andExpect(status().isConflict());
  }

  @ParameterizedTest
  @CsvSource({
    "DELUXE,' '",
    "201,' '",
    "\"floor\":2,\"floor\":0"
  })
  void validation(String from, String to) throws Exception {
    mvc.perform(admin(post(BASE)).contentType("application/json").content(BODY.replace(from, to)))
        .andExpect(status().isBadRequest());
  }

  @ParameterizedTest
  @ValueSource(strings = {"id", "deleted", "deletedAt", "createdAt", "status", "updatedAt",
      "capacity", "pricePerNight", "amenities", "roomTypeId"})
  void rejectsManagedFields(String field) throws Exception {
    String json = BODY.replace("{", "{\"" + field + "\":null,");
    mvc.perform(admin(post(BASE)).contentType("application/json").content(json))
        .andExpect(status().isBadRequest());
    mvc.perform(admin(put(BASE + "/1")).contentType("application/json").content(json))
        .andExpect(status().isBadRequest());
  }

  @Test
  void rejectsLongDescription() throws Exception {
    mvc.perform(
            admin(post(BASE))
                .contentType("application/json")
                .content(BODY.replace("Ban công", "x".repeat(1001))))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.description").isNotEmpty());
  }

  @Test
  void publicListAndDetails() throws Exception {
    mvc.perform(get(BASE))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.page").value(0))
        .andExpect(jsonPath("$.data.size").value(10))
        .andExpect(jsonPath("$.data.totalElements").value(2))
        .andExpect(jsonPath("$.data.content[0].roomNumber").value("102"));
    mvc.perform(get(BASE + "/1"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.id").value(1))
        .andExpect(jsonPath("$.data.roomNumber").value("101"))
        .andExpect(jsonPath("$.data.amenities").value(DELUXE_AMENITIES));
    mvc.perform(get(BASE + "/99999")).andExpect(status().isNotFound());
    mvc.perform(get(BASE + "?size=1&page=1&sort=pricePerNight,asc"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.totalPages").value(2))
        .andExpect(jsonPath("$.data.content[0].roomNumber").value("101"));
  }

  @Test
  void filterBeforePaginationAndIncludeBoundaries() throws Exception {
    mvc.perform(
            get(
                BASE
                    + "?floor=1&roomNumber=10&roomType=DELUXE&minPrice=500000&maxPrice=500000&capacity=1&status=ACTIVE&size=1"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.totalElements").value(1))
        .andExpect(jsonPath("$.data.content[0].id").value(1));
    mvc.perform(get(BASE + "?capacity=3")).andExpect(jsonPath("$.data.content").isEmpty());
    mvc.perform(get(BASE + "?maxPrice=300000"))
        .andExpect(jsonPath("$.data.totalElements").value(1))
        .andExpect(jsonPath("$.data.content[0].id").value(2));
    mvc.perform(get("/internal/rooms?maxPrice=300000").header("X-Internal", "test-key"))
        .andExpect(jsonPath("$[0].roomNumber").value("102"))
        .andExpect(jsonPath("$[1]").doesNotExist());
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "?floor=0",
        "?status=BOOKED",
        "?page=-1",
        "?page=bad",
        "?page=2147483647",
        "?size=101",
        "?size=0",
        "?sort=status,x",
        "?sort=deleted,asc",
        "?minPrice=5&maxPrice=1",
        "?maxPrice=-1",
        "/0",
        "/-1",
        "/abc",
        "/1.1"
      })
  void invalidParameters(String query) throws Exception {
    mvc.perform(get(BASE + query))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.status").value("BAD_REQUEST"));
  }

  @Test
  void unknownType() throws Exception {
    String body = BODY.replace("DELUXE", "UNKNOWN");
    mvc.perform(admin(post(BASE)).contentType("application/json").content(body))
        .andExpect(status().isNotFound());
    mvc.perform(admin(put(BASE + "/1")).contentType("application/json").content(body))
        .andExpect(status().isNotFound());
    mvc.perform(get(BASE).param("roomType", "a".repeat(101))).andExpect(status().isBadRequest());
    mvc.perform(get(BASE + "?roomType=bad")).andExpect(jsonPath("$.data.content").isEmpty());
  }

  @Test
  void updateAndUniqueNumber() throws Exception {
    mvc.perform(statusRequest("ADMIN", "MAINTENANCE")).andExpect(status().isOk());
    mvc.perform(
            admin(put(BASE + "/1"))
                .contentType("application/json")
                .content(BODY.replace("201", "101")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.status").value("MAINTENANCE"))
        .andExpect(jsonPath("$.data.pricePerNight").value(500000))
        .andExpect(jsonPath("$.data.amenities").value(DELUXE_AMENITIES));
    mvc.perform(
            admin(put(BASE + "/1"))
                .contentType("application/json")
                .content(BODY.replace("201", "102")))
        .andExpect(status().isConflict());
    mvc.perform(admin(put(BASE + "/1")).contentType("application/json").content(BODY))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.roomNumber").value("201"));
  }

  @Test
  void staleOrOccupiedRoomCannotBeChangedEvenByAdmin() throws Exception {
    mvc.perform(admin(patch(BASE + "/1/status")).contentType("application/json")
        .content("{\"status\":\"CLEANING\",\"expectedUpdatedAt\":\"2001-01-01T00:00:00\"}"))
        .andExpect(status().isConflict());
    verifyNoInteractions(usage);
    doThrow(new BusinessException("occupied")).when(usage).requireVacant(1L);
    mvc.perform(statusRequest("RECEPTIONIST", "MAINTENANCE")).andExpect(status().isConflict());
    mvc.perform(statusRequest("ADMIN", "INACTIVE")).andExpect(status().isConflict());
    doThrow(new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "offline"))
        .when(usage).requireVacant(1L);
    mvc.perform(statusRequest("RECEPTIONIST", "CLEANING")).andExpect(status().isServiceUnavailable());
    mvc.perform(get(BASE + "/1")).andExpect(jsonPath("$.data.status").value("ACTIVE"));
  }

  @Test
  void onlyInternalCheckoutCanQueueCleaningDuringOccupancy() throws Exception {
    var path = "/internal/rooms/1/cleaning?bookingId=" + java.util.UUID.randomUUID();
    mvc.perform(as(put(path), "ADMIN")).andExpect(status().isForbidden());
    mvc.perform(put(path).header("X-Internal", "test-key")).andExpect(status().isNoContent());
    mvc.perform(put(path).header("X-Internal", "test-key")).andExpect(status().isNoContent());
    mvc.perform(get(BASE + "/1")).andExpect(status().isNotFound());
    mvc.perform(as(get(BASE + "/1"), "RECEPTIONIST"))
        .andExpect(jsonPath("$.data.status").value("CLEANING"));
    verifyNoInteractions(usage);
  }

  @Test
  void staffVisibilityAndDeskTransitions() throws Exception {
    mvc.perform(statusRequest("RECEPTIONIST", "CLEANING")).andExpect(status().isOk());
    mvc.perform(statusRequest("RECEPTIONIST", "ACTIVE")).andExpect(status().isOk());
    mvc.perform(statusRequest("RECEPTIONIST", "MAINTENANCE")).andExpect(status().isOk());
    mvc.perform(statusRequest("RECEPTIONIST", "CLEANING")).andExpect(status().isOk());
    mvc.perform(statusRequest("RECEPTIONIST", "ACTIVE")).andExpect(status().isOk());
    mvc.perform(statusRequest("RECEPTIONIST", "INACTIVE")).andExpect(status().isForbidden());
    mvc.perform(statusRequest("ADMIN", "MAINTENANCE")).andExpect(status().isOk());
    mvc.perform(statusRequest("RECEPTIONIST", "ACTIVE")).andExpect(status().isForbidden());
    mvc.perform(statusRequest("ADMIN", "MAINTENANCE")).andExpect(status().isConflict());
    mvc.perform(statusRequest("ADMIN", "OCCUPIED")).andExpect(status().isBadRequest());
    for (String role : List.of("ADMIN", "RECEPTIONIST")) {
      mvc.perform(as(get(BASE + "?status=MAINTENANCE"), role))
          .andExpect(jsonPath("$.data.totalElements").value(1));
      mvc.perform(as(get(BASE + "/1"), role)).andExpect(status().isOk());
    }
    mvc.perform(get(BASE + "?status=MAINTENANCE")).andExpect(jsonPath("$.data.content").isEmpty());
    mvc.perform(as(get(BASE + "?status=MAINTENANCE"), "CUSTOMER"))
        .andExpect(jsonPath("$.data.content").isEmpty());
    mvc.perform(get(BASE + "/1")).andExpect(status().isNotFound());
    mvc.perform(as(get(BASE + "/1"), "CUSTOMER")).andExpect(status().isNotFound());
    mvc.perform(get("/internal/rooms/1").header("X-Internal", "test-key"))
        .andExpect(status().isNotFound());
    mvc.perform(get("/internal/rooms")).andExpect(status().isUnauthorized());
  }

  @ParameterizedTest
  @ValueSource(strings = {"CUSTOMER", "RECEPTIONIST"})
  void onlyAdminCanWrite(String role) throws Exception {
    mvc.perform(as(post(BASE), role).contentType("application/json").content(BODY))
        .andExpect(status().isForbidden());
    mvc.perform(as(put(BASE + "/1"), role).contentType("application/json").content(BODY))
        .andExpect(status().isForbidden());
    mvc.perform(as(delete(BASE + "/1"), role)).andExpect(status().isForbidden());
    mvc.perform(delete(BASE + "/1")).andExpect(status().isUnauthorized());
    mvc.perform(statusRequest("CUSTOMER", "CLEANING")).andExpect(status().isForbidden());
    verifyNoInteractions(usage);
  }

  @Test
  void softDelete() throws Exception {
    mvc.perform(admin(delete(BASE + "/1"))).andExpect(status().isOk());
    verify(usage).requireUnused(1L);
    repository.flush();
    var room = repository.findById(1L).orElseThrow();
    assertTrue(room.isDeleted());
    assertNotNull(room.getDeletedAt());
    assertEquals(2, repository.count());
    mvc.perform(admin(delete(BASE + "/1"))).andExpect(status().isNotFound());
    mvc.perform(admin(get(BASE + "/1"))).andExpect(status().isNotFound());
    mvc.perform(admin(get(BASE))).andExpect(jsonPath("$.data.totalElements").value(1));
    mvc.perform(statusRequest("ADMIN", "CLEANING")).andExpect(status().isNotFound());
    mvc.perform(admin(put(BASE + "/1")).contentType("application/json").content(BODY))
        .andExpect(status().isNotFound());
  }

  @ParameterizedTest
  @EnumSource(
      value = HttpStatus.class,
      names = {"CONFLICT", "SERVICE_UNAVAILABLE"})
  void cannotDeleteIfBusyOrUnavailable(HttpStatus error) throws Exception {
    doThrow(new BusinessException(error, "Không thể xóa")).when(usage).requireUnused(1L);
    mvc.perform(admin(delete(BASE + "/1"))).andExpect(status().is(error.value()));
    assertFalse(repository.findById(1L).orElseThrow().isDeleted());
  }
}
