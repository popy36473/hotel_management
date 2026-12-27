package vn.hotel.billing.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;
import vn.hotel.billing.dto.response.ChargeResponse;
import vn.hotel.billing.entity.Charge;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface ChargeMapper {
  ChargeResponse toResponse(Charge entity);
}
