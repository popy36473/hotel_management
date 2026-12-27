package vn.hotel.hotel;

import static org.hamcrest.Matchers.contains;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import vn.hotel.hotel.repository.RoomTypeRepository;

class RoomTypeApiTest extends RoomApiSupport {
  private static final String TYPES = "/api/room-types";
  private static final String TYPE = """
      {"name":"  studio  ","capacity":3,"pricePerNight":600000,
       "amenities":"WiFi, sofa","description":"Phòng rộng"}
      """;
  private static final String ROOM = """
      {"roomNumber":"201","floor":2,"roomType":"  staNdard "}
      """;

  @Autowired RoomTypeRepository types;
  @Autowired EntityManager entityManager;

  private ResultActions write(MockHttpServletRequestBuilder request, String body) throws Exception {
    return mvc.perform(admin(request).contentType("application/json").content(body));
  }

  @Test
  void customTypeLifecycle() throws Exception {
    write(post(TYPES), TYPE)
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.data.name").value("STUDIO"))
        .andExpect(jsonPath("$.data.createdAt").isNotEmpty())
        .andExpect(jsonPath("$.data.updatedAt").isNotEmpty());
    long id = types.findByNameAndDeletedFalse("STUDIO").orElseThrow().getId();
    write(post(TYPES), TYPE.replace("  studio  ", "Studio")).andExpect(status().isConflict());
    write(put(TYPES + "/" + id), TYPE.replace("studio", "standard"))
        .andExpect(status().isConflict());
    write(put(TYPES + "/" + id), TYPE.replace("studio", "căn hộ"))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data.name").value("CĂN HỘ"));
    mvc.perform(get(TYPES + "/" + id))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data.name").value("CĂN HỘ"));
    mvc.perform(admin(delete(TYPES + "/" + id))).andExpect(status().isOk());
    types.flush();
    entityManager.clear();
    var deleted = types.findById(id).orElseThrow();
    assertTrue(deleted.isDeleted());
    assertNotNull(deleted.getDeletedAt());
    mvc.perform(get(TYPES + "/" + id)).andExpect(status().isNotFound());
    mvc.perform(get(TYPES)).andExpect(jsonPath("$.data.totalElements").value(5));
    write(post(BASE), ROOM.replace("staNdard", "căn hộ")).andExpect(status().isNotFound());
    write(put(BASE + "/1"), ROOM.replace("staNdard", "căn hộ")).andExpect(status().isNotFound());
    write(post(TYPES), TYPE.replace("studio", "căn hộ")).andExpect(status().isConflict());
  }

  @Test
  void cannotDeleteInUseEvenWhenRoomInactive() throws Exception {
    write(patch(BASE + "/2/status"), "{\"status\":\"INACTIVE\"}").andExpect(status().isOk());
    mvc.perform(admin(delete(TYPES + "/1")))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.message").value("Không thể xóa loại phòng đang được sử dụng"));
    mvc.perform(admin(delete(BASE + "/2"))).andExpect(status().isOk());
    mvc.perform(get(TYPES + "/1")).andExpect(status().isOk());
    mvc.perform(admin(delete(TYPES + "/1"))).andExpect(status().isOk());
  }

  @ParameterizedTest
  @CsvSource({"600000,0", "600000,-1", "600000,1.5", "3,0", "3,-1", "studio,' '"})
  void invalidType(String from, String to) throws Exception {
    write(post(TYPES), TYPE.replace(from, to)).andExpect(status().isBadRequest());
    write(put(TYPES + "/1"), TYPE.replace(from, to)).andExpect(status().isBadRequest());
  }

  @ParameterizedTest
  @ValueSource(strings = {"/0", "/-1", "/abc", "?size=101", "?capacity=0",
      "?minPrice=2&maxPrice=1", "?sort=name,desc", "?page=-1"})
  void invalidParameters(String suffix) throws Exception {
    mvc.perform(get(TYPES + suffix)).andExpect(status().isBadRequest());
  }

  @Test
  void searchTypes() throws Exception {
    mvc.perform(get(TYPES + "?page=1&size=1&sort=pricePerNight,asc&minPrice=300000&maxPrice=500000"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.totalElements").value(3))
        .andExpect(jsonPath("$.data.content[0].name").value("SUPERIOR"));
    mvc.perform(get(TYPES + "?name=tan")).andExpect(jsonPath("$.data.content[0].name").value("STANDARD"));
    mvc.perform(get(TYPES + "?capacity=3")).andExpect(jsonPath("$.data.totalElements").value(1))
        .andExpect(jsonPath("$.data.content[0].name").value("FAMILY"));
    mvc.perform(get(TYPES + "/99999")).andExpect(status().isNotFound());
  }

  @ParameterizedTest
  @ValueSource(strings = {"CUSTOMER", "RECEPTIONIST"})
  void onlyAdminCanWrite(String role) throws Exception {
    mvc.perform(as(get(TYPES), role)).andExpect(status().isOk());
    mvc.perform(as(get(TYPES + "/1"), role)).andExpect(status().isOk());
    mvc.perform(as(post(TYPES), role).contentType("application/json").content(TYPE))
        .andExpect(status().isForbidden());
    mvc.perform(as(put(TYPES + "/1"), role).contentType("application/json").content(TYPE))
        .andExpect(status().isForbidden());
    mvc.perform(as(delete(TYPES + "/1"), role)).andExpect(status().isForbidden());
    mvc.perform(post(TYPES)).andExpect(status().isUnauthorized());
  }

  @Test
  void customNameSurvivesRenameAndPreservesRoomDescription() throws Exception {
    write(post(TYPES), TYPE).andExpect(status().isCreated());
    long id = types.findByNameAndDeletedFalse("STUDIO").orElseThrow().getId();
    String room = """
        {"roomNumber":"101","floor":1,"roomType":"studio","description":"Hướng hồ"}
        """;
    write(put(BASE + "/1"), room).andExpect(status().isOk())
        .andExpect(jsonPath("$.data.roomTypeId").value(id));
    write(put(TYPES + "/" + id), TYPE.replace("studio", "lake view"))
        .andExpect(status().isOk());
    entityManager.clear();
    mvc.perform(get(BASE + "/1")).andExpect(jsonPath("$.data.roomType").value("LAKE VIEW"))
        .andExpect(jsonPath("$.data.description").value("Hướng hồ"));
    mvc.perform(get(BASE + "?sort=capacity,desc"))
        .andExpect(jsonPath("$.data.content[0].id").value(1));
    mvc.perform(get(BASE + "?sort=roomType,asc"))
        .andExpect(jsonPath("$.data.content[0].roomType").value("LAKE VIEW"));
  }

  @Test
  void changeTypeAndUseCurrentPriceForEveryRoom() throws Exception {
    write(post(BASE), ROOM)
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.data.roomTypeId").value(1))
        .andExpect(jsonPath("$.data.roomType").value("STANDARD"))
        .andExpect(jsonPath("$.data.pricePerNight").value(300000))
        .andExpect(jsonPath("$.data.description").value("Phòng tiêu chuẩn"));
    write(put(BASE + "/1"), ROOM.replace("201", "101"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.pricePerNight").value(300000));
    write(put(TYPES + "/1"), TYPE.replace("studio", "standard").replace("600000", "350000"))
        .andExpect(status().isOk());
    entityManager.clear();
    mvc.perform(get(BASE + "?roomType=standard&capacity=3&sort=pricePerNight,asc"))
        .andExpect(jsonPath("$.data.totalElements").value(3))
        .andExpect(jsonPath("$.data.content[*].pricePerNight",
            contains(350000, 350000, 350000)))
        .andExpect(jsonPath("$.data.content[0].capacity").value(3))
        .andExpect(jsonPath("$.data.content[0].amenities").value("WiFi, sofa"))
        .andExpect(jsonPath("$.data.content[0].description").value("Phòng rộng"));
    mvc.perform(get("/internal/rooms/1").header("X-Internal", "test-key"))
        .andExpect(jsonPath("$.pricePerNight").value(350000))
        .andExpect(jsonPath("$.roomNumber").value("101"))
        .andExpect(jsonPath("$.roomType").value("STANDARD"));
  }
}
