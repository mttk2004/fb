package com.orbi.user.mapper;

import com.orbi.user.dto.UpdateProfileRequest;
import com.orbi.user.entity.Gender;
import com.orbi.user.entity.UserProfile;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.NullValuePropertyMappingStrategy;

@Mapper(
        componentModel = "spring",
        nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE
)
public interface UserProfileMapper {
    @Mapping(target = "fullName", ignore = true)
    @Mapping(target = "firstName", ignore = true)
    @Mapping(target = "lastName", ignore = true)
    void updateProfileFromRequest(
            UpdateProfileRequest request,
            @MappingTarget UserProfile profile
    );

    default Gender mapGender(String gender) {
        return Gender.fromString(gender);
    }
}
