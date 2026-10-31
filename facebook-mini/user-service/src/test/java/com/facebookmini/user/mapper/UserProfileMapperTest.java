package com.facebookmini.user.mapper;

import com.facebookmini.user.dto.UpdateProfileRequest;
import com.facebookmini.user.entity.Gender;
import com.facebookmini.user.entity.UserProfile;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;

class UserProfileMapperTest {

    private final UserProfileMapper mapper = new UserProfileMapperImpl();

    @Test
    @DisplayName("updateProfileFromRequest should ignore name fields and map other fields")
    void testUpdateProfileFromRequest_ignoresNameFields() {
        UserProfile profile = new UserProfile();
        profile.setFullName("Original Full Name");
        profile.setFirstName("Original First");
        profile.setLastName("Original Last");
        profile.setBio("Original Bio");

        UpdateProfileRequest request = new UpdateProfileRequest(
                "New Full Name",
                "New First",
                "New Last",
                "http://avatar.url",
                "http://cover.url",
                LocalDate.of(2000, 1, 1),
                "FEMALE",
                "Updated Bio"
        );

        mapper.updateProfileFromRequest(request, profile);

        // Verify name fields are strictly ignored (delegated to syncName)
        assertEquals("Original Full Name", profile.getFullName());
        assertEquals("Original First", profile.getFirstName());
        assertEquals("Original Last", profile.getLastName());

        // Verify other fields are properly mapped
        assertEquals("http://avatar.url", profile.getAvatarUrl());
        assertEquals("http://cover.url", profile.getCoverUrl());
        assertEquals(LocalDate.of(2000, 1, 1), profile.getDob());
        assertEquals(Gender.FEMALE, profile.getGender());
        assertEquals("Updated Bio", profile.getBio());
    }

    @Test
    @DisplayName("updateProfileFromRequest should ignore null values in request")
    void testUpdateProfileFromRequest_ignoresNullValues() {
        UserProfile profile = new UserProfile();
        profile.setBio("Existing Bio");
        profile.setAvatarUrl("http://existing.avatar");

        UpdateProfileRequest request = new UpdateProfileRequest(
                null, null, null, null, null, null, null, null
        );

        mapper.updateProfileFromRequest(request, profile);

        assertEquals("Existing Bio", profile.getBio());
        assertEquals("http://existing.avatar", profile.getAvatarUrl());
    }
}
