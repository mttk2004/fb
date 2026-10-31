package com.facebookmini.user.event;

import com.facebookmini.common.event.UserRegisteredEvent;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.repository.UserProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserRegisteredEventListenerTest {

    @Mock
    private UserProfileRepository userProfileRepository;

    private UserRegisteredEventListener listener;

    @BeforeEach
    void setUp() {
        listener = new UserRegisteredEventListener(userProfileRepository);
    }

    @Test
    @DisplayName("handleUserRegisteredEvent should create profile when not exists")
    void testHandleUserRegisteredEventSuccess() {
        UserRegisteredEvent event = new UserRegisteredEvent("user-1", "john_doe", "john@example.com", "John Doe");
        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.empty());

        listener.handleUserRegisteredEvent(event);

        ArgumentCaptor<UserProfile> captor = ArgumentCaptor.forClass(UserProfile.class);
        verify(userProfileRepository).save(captor.capture());
        UserProfile saved = captor.getValue();
        assertEquals("user-1", saved.getUserId());
        assertEquals("john_doe", saved.getUsername());
        assertEquals("John Doe", saved.getFullName());
    }

    @Test
    @DisplayName("handleUserRegisteredEvent should skip creation when profile already exists")
    void testHandleUserRegisteredEventAlreadyExists() {
        UserRegisteredEvent event = new UserRegisteredEvent("user-1", "john_doe", "john@example.com", "John Doe");
        UserProfile existing = new UserProfile();
        existing.setUserId("user-1");
        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(existing));

        listener.handleUserRegisteredEvent(event);

        verify(userProfileRepository, never()).save(any());
    }

    @Test
    @DisplayName("handleUserRegisteredEvent should safely catch DataIntegrityViolationException on race condition")
    void testHandleUserRegisteredEventDataIntegrityViolationHandled() {
        UserRegisteredEvent event = new UserRegisteredEvent("user-1", "john_doe", "john@example.com", "John Doe");
        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.empty());
        when(userProfileRepository.save(any(UserProfile.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate key value violates unique constraint"));

        assertDoesNotThrow(() -> listener.handleUserRegisteredEvent(event));

        verify(userProfileRepository).save(any(UserProfile.class));
    }
}
