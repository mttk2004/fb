package com.facebookmini.search.kafka;

import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.event.UserRegisteredEvent;
import com.facebookmini.search.document.PostDocument;
import com.facebookmini.search.document.UserDocument;
import com.facebookmini.search.repository.UserSearchRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.mapping.IndexCoordinates;
import org.springframework.data.elasticsearch.core.query.UpdateQuery;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserProfileSearchConsumerTest {

    @Mock
    private ElasticsearchOperations elasticsearchOperations;
    @Mock
    private UserSearchRepository userSearchRepository;

    private UserProfileSearchConsumer consumer;

    @BeforeEach
    void setUp() {
        consumer = new UserProfileSearchConsumer(elasticsearchOperations, userSearchRepository);
    }

    @Test
    @DisplayName("consumeUserRegistered should save new UserDocument to Elasticsearch")
    void testConsumeUserRegistered() {
        UserRegisteredEvent event = new UserRegisteredEvent("user-1", "john_doe", "john@example.com", "John Doe");

        consumer.consumeUserRegistered(event);

        ArgumentCaptor<UserDocument> captor = ArgumentCaptor.forClass(UserDocument.class);
        verify(userSearchRepository).save(captor.capture());
        UserDocument saved = captor.getValue();
        assertEquals("user-1", saved.getId());
        assertEquals("john_doe", saved.getUsername());
        assertEquals("John Doe", saved.getFullName());
    }

    @Test
    @DisplayName("consumeUserProfileUpdated should execute updateByQuery on posts index and update UserDocument")
    void testConsumeUserProfileUpdated_withUpdates() {
        UserProfileUpdatedEvent event = new UserProfileUpdatedEvent(
                "user-1", "john_new", "Johnathan Doe", "http://example.com/avatar.png"
        );

        UserDocument existingUser = UserDocument.builder()
                .id("user-1")
                .userId("user-1")
                .username("john_old")
                .fullName("John Doe")
                .avatarUrl("http://example.com/old.png")
                .build();

        when(userSearchRepository.findById("user-1")).thenReturn(Optional.of(existingUser));
        when(elasticsearchOperations.getIndexCoordinatesFor(PostDocument.class)).thenReturn(IndexCoordinates.of("posts"));

        consumer.consumeUserProfileUpdated(event);

        // Verify UpdateByQuery on PostDocument
        ArgumentCaptor<UpdateQuery> queryCaptor = ArgumentCaptor.forClass(UpdateQuery.class);
        verify(elasticsearchOperations).updateByQuery(queryCaptor.capture(), eq(IndexCoordinates.of("posts")));
        UpdateQuery executedQuery = queryCaptor.getValue();
        assertNotNull(executedQuery);
        assertTrue(executedQuery.getScript().contains("authorName"));
        assertTrue(executedQuery.getScript().contains("authorAvatarUrl"));
        assertEquals("Johnathan Doe", executedQuery.getParams().get("authorName"));
        assertEquals("http://example.com/avatar.png", executedQuery.getParams().get("authorAvatarUrl"));

        // Verify UserDocument update
        verify(userSearchRepository).save(existingUser);
        assertEquals("john_new", existingUser.getUsername());
        assertEquals("Johnathan Doe", existingUser.getFullName());
        assertEquals("http://example.com/avatar.png", existingUser.getAvatarUrl());
    }

    @Test
    @DisplayName("consumeUserProfileUpdated should update isVerified flag on UserDocument")
    void testConsumeUserProfileUpdated_isVerified() {
        UserProfileUpdatedEvent event = new UserProfileUpdatedEvent(
                "user-1", "john_doe", "John Doe", "http://example.com/avatar.png", true
        );

        UserDocument existingUser = UserDocument.builder()
                .id("user-1")
                .userId("user-1")
                .username("john_doe")
                .fullName("John Doe")
                .isVerified(false)
                .build();

        when(userSearchRepository.findById("user-1")).thenReturn(Optional.of(existingUser));
        when(elasticsearchOperations.getIndexCoordinatesFor(PostDocument.class)).thenReturn(IndexCoordinates.of("posts"));

        consumer.consumeUserProfileUpdated(event);

        verify(userSearchRepository).save(existingUser);
        assertTrue(existingUser.getIsVerified());
    }

    @Test
    @DisplayName("consumeUserProfileUpdated should update isActive flag on UserDocument when admin locks user")
    void testConsumeUserProfileUpdated_isActive() {
        UserProfileUpdatedEvent event = new UserProfileUpdatedEvent(
                "user-1", "john_doe", "John Doe", "http://example.com/avatar.png", true, false
        );

        UserDocument existingUser = UserDocument.builder()
                .id("user-1")
                .userId("user-1")
                .username("john_doe")
                .fullName("John Doe")
                .isActive(true)
                .build();

        when(userSearchRepository.findById("user-1")).thenReturn(Optional.of(existingUser));
        when(elasticsearchOperations.getIndexCoordinatesFor(PostDocument.class)).thenReturn(IndexCoordinates.of("posts"));

        consumer.consumeUserProfileUpdated(event);

        verify(userSearchRepository).save(existingUser);
        assertFalse(existingUser.getIsActive());
    }

    @Test
    @DisplayName("consumeUserProfileUpdated should skip updateByQuery when displayName and avatarUrl are empty")
    void testConsumeUserProfileUpdated_noAuthorChanges() {
        UserProfileUpdatedEvent event = new UserProfileUpdatedEvent(
                "user-1", "john_new", null, null
        );

        UserDocument existingUser = UserDocument.builder()
                .id("user-1")
                .userId("user-1")
                .username("john_old")
                .fullName("John Doe")
                .build();

        when(userSearchRepository.findById("user-1")).thenReturn(Optional.of(existingUser));

        consumer.consumeUserProfileUpdated(event);

        verifyNoInteractions(elasticsearchOperations);
        verify(userSearchRepository).save(existingUser);
        assertEquals("john_new", existingUser.getUsername());
    }
}
