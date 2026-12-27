package vn.hotel.booking.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;
import vn.hotel.booking.dto.response.BookingResponse;
import vn.hotel.booking.entity.Booking;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface BookingMapper {
  BookingResponse toResponse(Booking entity);
}
