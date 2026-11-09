package com.facebookmini.search.dto;

import com.facebookmini.search.document.PostDocument;
import com.facebookmini.search.document.UserDocument;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class SearchDtoMappingTest {

    @Test
    @DisplayName("PostSearchResponse.from should map all fields correctly from PostDocument")
    void testPostSearchResponse_from() {
        Instant now = Instant.now();
        PostDocument doc = PostDocument.builder()
                .id("post-1")
                .userId("user-1")
                .authorName("Author")
                .authorAvatarUrl("http://example.com/avatar.jpg")
                .mediaUrls(List.of("http://example.com/pic.jpg"))
                .content("Content here")
                .visibility("PUBLIC")
                .createdAt(now)
                .build();

        PostSearchResponse response = PostSearchResponse.from(doc);

        assertThat(response).isNotNull();
        assertThat(response.id()).isEqualTo("post-1");
        assertThat(response.userId()).isEqualTo("user-1");
        assertThat(response.authorName()).isEqualTo("Author");
        assertThat(response.authorAvatarUrl()).isEqualTo("http://example.com/avatar.jpg");
        assertThat(response.mediaUrls()).containsExactly("http://example.com/pic.jpg");
        assertThat(response.content()).isEqualTo("Content here");
        assertThat(response.visibility()).isEqualTo("PUBLIC");
        assertThat(response.createdAt()).isEqualTo(now);
    }

    @Test
    @DisplayName("PostSearchResponse.from should return null when doc is null")
    void testPostSearchResponse_null() {
        assertThat(PostSearchResponse.from(null)).isNull();
    }

    @Test
    @DisplayName("UserSearchResponse.from should map all fields correctly from UserDocument")
    void testUserSearchResponse_from() {
        UserDocument doc = UserDocument.builder()
                .id("user-1")
                .userId("user-1")
                .username("john_doe")
                .fullName("John Doe")
                .avatarUrl("http://example.com/avatar.png")
                .isVerified(true)
                .build();

        UserSearchResponse response = UserSearchResponse.from(doc);

        assertThat(response).isNotNull();
        assertThat(response.id()).isEqualTo("user-1");
        assertThat(response.userId()).isEqualTo("user-1");
        assertThat(response.username()).isEqualTo("john_doe");
        assertThat(response.fullName()).isEqualTo("John Doe");
        assertThat(response.avatarUrl()).isEqualTo("http://example.com/avatar.png");
        assertThat(response.isVerified()).isTrue();
    }

    @Test
    @DisplayName("UserSearchResponse.from should return null when doc is null")
    void testUserSearchResponse_null() {
        assertThat(UserSearchResponse.from(null)).isNull();
    }
}
