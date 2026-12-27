package vn.hotel.hotel.mapper;

import org.mapstruct.*;
import vn.hotel.hotel.dto.request.RoomCreateRequest;
import vn.hotel.hotel.dto.request.RoomUpdateRequest;
import vn.hotel.hotel.dto.response.RoomResponse;
import vn.hotel.hotel.entity.Room;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface RoomMapper {
  @Mapping(target = "roomTypeId", source = "roomType.id")
  @Mapping(target = "roomType", source = "roomType.name")
  @Mapping(target = "pricePerNight", source = "roomType.pricePerNight")
  @Mapping(target = "capacity", source = "roomType.capacity")
  @Mapping(target = "amenities", source = "roomType.amenities")
  @Mapping(target = "description", expression = "java(descriptionOf(room))")
  RoomResponse toResponse(Room room);

  @Mapping(target = "id", ignore = true)
  @Mapping(target = "deleted", ignore = true)
  @Mapping(target = "deletedAt", ignore = true)
  @Mapping(target = "createdAt", ignore = true)
  @Mapping(target = "updatedAt", ignore = true)
  @Mapping(target = "status", ignore = true)
  @Mapping(target = "roomType", ignore = true)
  Room toEntity(RoomCreateRequest request);

  @Mapping(target = "id", ignore = true)
  @Mapping(target = "deleted", ignore = true)
  @Mapping(target = "deletedAt", ignore = true)
  @Mapping(target = "createdAt", ignore = true)
  @Mapping(target = "updatedAt", ignore = true)
  @Mapping(target = "status", ignore = true)
  @Mapping(target = "roomType", ignore = true)
  void update(RoomUpdateRequest request, @MappingTarget Room room);

  default String descriptionOf(Room room) {
    String description = room.getDescription();
    return description == null || description.isBlank()
        ? room.getRoomType().getDescription()
        : description;
  }
}
