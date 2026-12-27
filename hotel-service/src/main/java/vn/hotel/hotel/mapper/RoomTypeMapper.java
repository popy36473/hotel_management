package vn.hotel.hotel.mapper;

import org.mapstruct.*;
import vn.hotel.hotel.dto.request.RoomTypeCreateRequest;
import vn.hotel.hotel.dto.request.RoomTypeUpdateRequest;
import vn.hotel.hotel.dto.response.RoomTypeResponse;
import vn.hotel.hotel.entity.RoomType;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface RoomTypeMapper {
  RoomTypeResponse toResponse(RoomType type);

  @Mapping(target = "id", ignore = true)
  @Mapping(target = "deleted", ignore = true)
  @Mapping(target = "deletedAt", ignore = true)
  @Mapping(target = "createdAt", ignore = true)
  @Mapping(target = "updatedAt", ignore = true)
  RoomType toEntity(RoomTypeCreateRequest request);

  @Mapping(target = "id", ignore = true)
  @Mapping(target = "deleted", ignore = true)
  @Mapping(target = "deletedAt", ignore = true)
  @Mapping(target = "createdAt", ignore = true)
  @Mapping(target = "updatedAt", ignore = true)
  void update(RoomTypeUpdateRequest request, @MappingTarget RoomType type);
}
