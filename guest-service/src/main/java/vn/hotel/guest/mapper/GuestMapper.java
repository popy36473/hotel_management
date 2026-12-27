package vn.hotel.guest.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;
import vn.hotel.guest.dto.response.GuestResponse;
import vn.hotel.guest.entity.Guest;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface GuestMapper {
  GuestResponse toResponse(Guest entity);
}
