package com.facebookmini.post.service;

import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.constant.AggregateTypeConstants;
import com.facebookmini.common.constant.CommonConstants;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.facebookmini.post.client.FriendshipClient;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.entity.AuthorProfileCache;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostOutboxEvent;
import com.facebookmini.post.entity.PostVisibility;
import com.facebookmini.post.repository.AuthorProfileCacheRepository;
import com.facebookmini.post.repository.PostOutboxEventRepository;
import com.facebookmini.post.repository.PostRepository;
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
