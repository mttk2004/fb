package com.orbi.post.service;

import com.orbi.common.exception.BusinessException;
import com.orbi.common.exception.ErrorCode;
import com.orbi.common.constant.AggregateTypeConstants;
import com.orbi.common.constant.CommonConstants;
import com.orbi.common.outbox.OutboxEventPublisherHelper;
import com.orbi.common.outbox.OutboxEventType;
import com.orbi.common.outbox.OutboxTriggerEvent;
import com.orbi.post.client.FriendshipClient;
import com.orbi.post.dto.AuthorSummary;
import com.orbi.post.entity.AuthorProfileCache;
import com.orbi.post.entity.Post;
import com.orbi.post.entity.PostOutboxEvent;
import com.orbi.post.entity.PostVisibility;
import com.orbi.post.repository.AuthorProfileCacheRepository;
import com.orbi.post.repository.PostOutboxEventRepository;
import com.orbi.post.repository.PostRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.Collections;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class PostSupportService {

    private final PostRepository postRepository;
    private final AuthorProfileCacheRepository authorProfileCacheRepository;
    private final PostOutboxEventRepository outboxEventRepository;
    private final OutboxEventPublisherHelper outboxHelper;
    private final ApplicationEventPublisher eventPublisher;
    private final FriendshipClient friendshipClient;

    public void saveOutboxEvent(String aggregateId, OutboxEventType eventType, Object payload) {
        PostOutboxEvent event = outboxHelper.buildEvent(
                new PostOutboxEvent(),
                AggregateTypeConstants.POST,
                aggregateId,
                eventType,
                payload
        );
        outboxEventRepository.save(event);
        eventPublisher.publishEvent(new OutboxTriggerEvent(AggregateTypeConstants.POST, aggregateId));
    }

    public AuthorSummary resolveAuthorSummary(String userId) {
        return authorProfileCacheRepository.findById(userId)
                .map(cache -> new AuthorSummary(
                        cache.getUserId(),
                        cache.getUsername(),
                        cache.getEffectiveDisplayName(),
                        cache.getAvatarUrl(),
                        Boolean.TRUE.equals(cache.getIsVerified())
                ))
                .orElseGet(() -> AuthorSummary.defaultFor(userId));
    }

    public Map<String, AuthorSummary> resolveAuthorMap(Collection<String> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return Collections.emptyMap();
        }
        return authorProfileCacheRepository.findByUserIdIn(userIds).stream()
                .collect(Collectors.toMap(
                        AuthorProfileCache::getUserId,
                        cache -> new AuthorSummary(
                                cache.getUserId(),
                                cache.getUsername(),
                                cache.getEffectiveDisplayName(),
                                cache.getAvatarUrl(),
                                Boolean.TRUE.equals(cache.getIsVerified())
                        )
                ));
    }

    public void validatePostVisibility(Post post, String viewerId) {
        if (viewerId != null && post.getUserId().equals(viewerId)) {
            return;
        }

        // Kiểm tra quan hệ Chặn (Block): Nếu 1 trong 2 người đã chặn người kia -> từ chối truy cập
        if (viewerId != null && !viewerId.isBlank()) {
            if (friendshipClient.isBlocked(viewerId, post.getUserId())) {
                throw new BusinessException(ErrorCode.TARGET_USER_BLOCKED);
            }
        }

        if (post.getVisibility() == PostVisibility.PUBLIC) {
            return;
        }

        if (viewerId == null || viewerId.isBlank()) {
            throw new BusinessException(ErrorCode.POST_ACCESS_DENIED);
        }

        if (post.getVisibility() == PostVisibility.FRIENDS_ONLY) {
            boolean isFriend = postRepository.areFriends(viewerId, post.getUserId());
            if (isFriend) {
                return;
            }
        }

        throw new BusinessException(ErrorCode.POST_ACCESS_DENIED);
    }
}
