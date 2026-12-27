package vn.hotel.notification.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;
import vn.hotel.notification.dto.response.NoticeResponse;
import vn.hotel.notification.entity.Notice;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface NoticeMapper {
  NoticeResponse toResponse(Notice entity);
}
