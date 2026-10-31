package com.facebookmini.friendship.entity;

import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.junit.jupiter.api.Assertions.*;

class FriendshipStatusTest {

    @Test
    @DisplayName("REJECTED handleSendRequest falls back to createdAt when updatedAt is null and throws cooldown if within 24h")
    void testRejectedCooldown_withNullUpdatedAt_withinCooldown() {
        Friendship fs = Friendship.createInitial("user-1", "user-2");
        fs.transitionTo(FriendshipStatus.REJECTED);
        fs.setRequesterId("user-1");
        fs.setReceiverId("user-2");
        fs.setCreatedAt(Instant.now().minus(2, ChronoUnit.HOURS));
        fs.setUpdatedAt(null);

        BusinessException ex = assertThrows(BusinessException.class, () ->
                FriendshipStatus.REJECTED.handleSendRequest(fs, "user-1", "user-2")
        );
        assertEquals(ErrorCode.FRIEND_REQUEST_COOLDOWN, ex.getErrorCode());
    }

    @Test
    @DisplayName("REJECTED handleSendRequest succeeds when updatedAt is null and createdAt is beyond 24h")
    void testRejectedCooldown_withNullUpdatedAt_beyondCooldown() {
        Friendship fs = Friendship.createInitial("user-1", "user-2");
        fs.transitionTo(FriendshipStatus.REJECTED);
        fs.setRequesterId("user-1");
        fs.setReceiverId("user-2");
        fs.setCreatedAt(Instant.now().minus(25, ChronoUnit.HOURS));
        fs.setUpdatedAt(null);

        assertDoesNotThrow(() ->
                FriendshipStatus.REJECTED.handleSendRequest(fs, "user-1", "user-2")
        );
        assertEquals(FriendshipStatus.PENDING, fs.getStatus());
    }

    @Test
    @DisplayName("REJECTED handleSendRequest does not throw NPE when both updatedAt and createdAt are null")
    void testRejectedCooldown_withBothTimestampsNull() {
        Friendship fs = Friendship.createInitial("user-1", "user-2");
        fs.transitionTo(FriendshipStatus.REJECTED);
        fs.setRequesterId("user-1");
        fs.setReceiverId("user-2");
        fs.setCreatedAt(null);
        fs.setUpdatedAt(null);

        assertDoesNotThrow(() ->
                FriendshipStatus.REJECTED.handleSendRequest(fs, "user-1", "user-2")
        );
        assertEquals(FriendshipStatus.PENDING, fs.getStatus());
    }

    @Test
    @DisplayName("REJECTED handleSendRequest respects updatedAt when present")
    void testRejectedCooldown_withUpdatedAtPresent() {
        Friendship fs = Friendship.createInitial("user-1", "user-2");
        fs.transitionTo(FriendshipStatus.REJECTED);
        fs.setRequesterId("user-1");
        fs.setReceiverId("user-2");
        fs.setCreatedAt(Instant.now().minus(48, ChronoUnit.HOURS));
        fs.setUpdatedAt(Instant.now().minus(1, ChronoUnit.HOURS));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                FriendshipStatus.REJECTED.handleSendRequest(fs, "user-1", "user-2")
        );
        assertEquals(ErrorCode.FRIEND_REQUEST_COOLDOWN, ex.getErrorCode());
    }
}
