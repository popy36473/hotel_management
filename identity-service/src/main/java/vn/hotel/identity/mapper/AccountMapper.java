package vn.hotel.identity.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;
import vn.hotel.identity.dto.response.JWTResponse;
import vn.hotel.identity.dto.response.UserResponse;
import vn.hotel.identity.entity.Account;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface AccountMapper {
  UserResponse toResponse(Account entity);

  @Mapping(target = "roles", expression = "java(java.util.List.of(entity.getRole()))")
  @Mapping(target = "type", ignore = true)
  JWTResponse toJwt(Account entity, String accessToken, String refreshToken);
}
