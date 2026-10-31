package com.facebookmini.post.service;

import com.facebookmini.common.constant.NotificationMessageConstants;
import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.util.Pageables;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostComment;
import com.facebookmini.post.repository.CommentLikeRepository;
import com.facebookmini.post.repository.PostCommentRepository;
import com.facebookmini.post.repository.PostLikeRepository;
import com.facebookmini.post.repository.PostRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class PostLikeService {

    private final PostRepository postRepository;
    private final PostLikeRepository postLikeRepository;
    private final CommentLikeRepository commentLikeRepository;
    private final PostCommentRepository postCommentRepository;
    private final PostSupportService postSupportService;
    private final RedisTemplate<String, Object> redisTemplate;

    private static final String LIKE_COUNT_PREFIX = RedisCacheConstants.POST_LIKE_COUNT_PREFIX;
    private static final String COMMENT_LIKE_COUNT_PREFIX = RedisCacheConstants.COMMENT_LIKE_COUNT_PREFIX;
    private static final String FEED_VERSION_PREFIX = RedisCacheConstants.FEED_VERSION_PREFIX;

    @Value("${application.cache.count-ttl:24h}")
    private Duration countCacheTtl;

    @Transactional
    public void likePost(String postId, String userId) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        postSupportService.validatePostVisibility(post, userId);

        boolean isNewLike = postLikeRepository.like(postId, userId);

        if (isNewLike) {
            redisTemplate.delete(LIKE_COUNT_PREFIX + postId);
            redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + userId);

            if (!post.getUserId().equals(userId)) {
                redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + post.getUserId());

                AuthorSummary actor = postSupportService.resolveAuthorSummary(userId);
                var event = new NotificationEvent(
                        post.getUserId(),
                        userId,
                        actor.displayName(),
                        actor.avatarUrl(),
                        NotificationType.LIKE,
                        postId,
                        NotificationMessageConstants.formatLike(actor.displayName())
                );
                postSupportService.saveOutboxEvent(post.getUserId(), OutboxEventType.NOTIFICATION, event);
            }
        }
    }

    @Transactional
    public void unlikePost(String postId, String userId) {
        boolean wasUnliked = postLikeRepository.unlike(postId, userId);

        if (wasUnliked) {
            redisTemplate.delete(LIKE_COUNT_PREFIX + postId);
            redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + userId);

            postRepository.findById(postId).ifPresent(post -> {
                if (!post.getUserId().equals(userId)) {
                    redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + post.getUserId());
                }
            });
        }
    }

    @Transactional
    public void likeComment(String postId, String commentId, String userId) {
        PostComment comment = postCommentRepository.findById(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.COMMENT_NOT_FOUND));

        if (!comment.getPostId().equals(postId)) {
            throw new BusinessException(ErrorCode.COMMENT_NOT_FOUND);
        }

        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        postSupportService.validatePostVisibility(post, userId);

        boolean isNewLike = commentLikeRepository.like(commentId, userId);

        if (isNewLike) {
            redisTemplate.delete(COMMENT_LIKE_COUNT_PREFIX + commentId);

            if (!comment.getUserId().equals(userId)) {
                AuthorSummary actor = postSupportService.resolveAuthorSummary(userId);
                var event = new NotificationEvent(
                        comment.getUserId(),
                        userId,
                        actor.displayName(),
                        actor.avatarUrl(),
                        NotificationType.LIKE_COMMENT,
                        postId,
                        NotificationMessageConstants.formatLikeComment(actor.displayName())
                );
                postSupportService.saveOutboxEvent(comment.getUserId(), OutboxEventType.NOTIFICATION, event);
            }
        }
    }

    @Transactional
    public void unlikeComment(String postId, String commentId, String userId) {
        PostComment comment = postCommentRepository.findById(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.COMMENT_NOT_FOUND));

        if (!comment.getPostId().equals(postId)) {
            throw new BusinessException(ErrorCode.COMMENT_NOT_FOUND);
        }

        boolean wasUnliked = commentLikeRepository.unlike(commentId, userId);

        if (wasUnliked) {
            redisTemplate.delete(COMMENT_LIKE_COUNT_PREFIX + commentId);
        }
    }

    @Transactional(readOnly = true)
    public PagedResponse<AuthorSummary> getCommentLikes(String postId, String commentId, String viewerId, int page, int size) {
        PostComment comment = postCommentRepository.findById(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.COMMENT_NOT_FOUND));

        if (!comment.getPostId().equals(postId)) {
            throw new BusinessException(ErrorCode.COMMENT_NOT_FOUND);
        }

        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        postSupportService.validatePostVisibility(post, viewerId);

        PageRequest pageRequest = Pageables.of(page, size);
        long totalElements = getCommentLikesCount(commentId);
        if (totalElements == 0) {
            return new PagedResponse<>(
                    Collections.emptyList(),
                    pageRequest.getPageNumber(),
                    pageRequest.getPageSize(),
                    0L,
                    0,
                    true
            );
        }

        List<String> likedUserIds = commentLikeRepository.findLikedUserIds(
                commentId,
                pageRequest.getPageSize(),
                pageRequest.getOffset()
        );

        Map<String, AuthorSummary> authorMap = postSupportService.resolveAuthorMap(likedUserIds);
        List<AuthorSummary> content = likedUserIds.stream()
                .map(uid -> authorMap.getOrDefault(uid, AuthorSummary.defaultFor(uid)))
                .toList();

        int totalPages = (int) Math.ceil((double) totalElements / pageRequest.getPageSize());
        boolean isLast = (pageRequest.getPageNumber() + 1) >= totalPages;

        return new PagedResponse<>(
                content,
                pageRequest.getPageNumber(),
                pageRequest.getPageSize(),
                totalElements,
                totalPages,
                isLast
        );
    }

    @Transactional(readOnly = true)
    public long getCommentLikesCount(String postId, String commentId, String viewerId) {
        PostComment comment = postCommentRepository.findById(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.COMMENT_NOT_FOUND));

        if (!comment.getPostId().equals(postId)) {
            throw new BusinessException(ErrorCode.COMMENT_NOT_FOUND);
        }

        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        postSupportService.validatePostVisibility(post, viewerId);
        return getCommentLikesCount(commentId);
    }

    @Transactional(readOnly = true)
    public long getCommentLikesCount(String commentId) {
        String key = COMMENT_LIKE_COUNT_PREFIX + commentId;
        Object val = redisTemplate.opsForValue().get(key);
        Long count = parseCount(val);
        if (count != null) {
            return count;
        }

        long dbCount = commentLikeRepository.count(commentId);
        redisTemplate.opsForValue().set(key, dbCount, countCacheTtl);
        return dbCount;
    }

    @Transactional(readOnly = true)
    public Map<String, Long> getCommentLikesCounts(Collection<String> commentIds) {
        if (commentIds == null || commentIds.isEmpty()) {
            return Collections.emptyMap();
        }

        List<String> distinctIds = commentIds.stream().distinct().toList();
        List<String> keys = distinctIds.stream().map(id -> COMMENT_LIKE_COUNT_PREFIX + id).toList();
        List<Object> values = redisTemplate.opsForValue().multiGet(keys);

        Map<String, Long> result = new HashMap<>();
        List<String> missingIds = new ArrayList<>();

        for (int i = 0; i < distinctIds.size(); i++) {
            String commentId = distinctIds.get(i);
            Object val = (values != null && i < values.size()) ? values.get(i) : null;
            Long count = parseCount(val);
            if (count != null) {
                result.put(commentId, count);
            } else {
                missingIds.add(commentId);
            }
        }

        if (!missingIds.isEmpty()) {
            Map<String, Long> dbCounts = commentLikeRepository.countBatch(missingIds);
            for (String commentId : missingIds) {
                long count = dbCounts.getOrDefault(commentId, 0L);
                result.put(commentId, count);
                redisTemplate.opsForValue().set(COMMENT_LIKE_COUNT_PREFIX + commentId, count, countCacheTtl);
            }
        }

        return result;
    }

    @Transactional(readOnly = true)
    public Set<String> findLikedCommentIds(String userId, Collection<String> commentIds) {
        if (userId == null || userId.isBlank() || commentIds == null || commentIds.isEmpty()) {
            return Collections.emptySet();
        }
        return commentLikeRepository.findLikedCommentIds(userId, commentIds);
    }

    @Transactional(readOnly = true)
    public PagedResponse<AuthorSummary> getPostLikes(String postId, String viewerId, int page, int size) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        postSupportService.validatePostVisibility(post, viewerId);

        PageRequest pageRequest = Pageables.of(page, size);
        long totalElements = getLikesCount(postId);
        if (totalElements == 0) {
            return new PagedResponse<>(
                    Collections.emptyList(),
                    pageRequest.getPageNumber(),
                    pageRequest.getPageSize(),
                    0L,
                    0,
                    true
            );
        }

        List<String> likedUserIds = postLikeRepository.findLikedUserIds(
                postId,
                pageRequest.getPageSize(),
                pageRequest.getOffset()
        );

        Map<String, AuthorSummary> authorMap = postSupportService.resolveAuthorMap(likedUserIds);
        List<AuthorSummary> content = likedUserIds.stream()
                .map(uid -> authorMap.getOrDefault(uid, AuthorSummary.defaultFor(uid)))
                .toList();

        int totalPages = (int) Math.ceil((double) totalElements / pageRequest.getPageSize());
        boolean isLast = (pageRequest.getPageNumber() + 1) >= totalPages;

        return new PagedResponse<>(
                content,
                pageRequest.getPageNumber(),
                pageRequest.getPageSize(),
                totalElements,
                totalPages,
                isLast
        );
    }

    @Transactional(readOnly = true)
    public long getLikesCount(String postId, String viewerId) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));
        postSupportService.validatePostVisibility(post, viewerId);
        return getLikesCount(postId);
    }

    @Transactional(readOnly = true)
    public long getLikesCount(String postId) {
        String key = LIKE_COUNT_PREFIX + postId;
        Object val = redisTemplate.opsForValue().get(key);
        Long count = parseCount(val);
        if (count != null) {
            return count;
        }

        long dbCount = postLikeRepository.count(postId);
        redisTemplate.opsForValue().set(key, dbCount, countCacheTtl);
        return dbCount;
    }

    @Transactional(readOnly = true)
    public Map<String, Long> getLikesCounts(Collection<String> postIds) {
        if (postIds == null || postIds.isEmpty()) {
            return Collections.emptyMap();
        }

        List<String> distinctIds = postIds.stream().distinct().toList();
        List<String> keys = distinctIds.stream().map(id -> LIKE_COUNT_PREFIX + id).toList();
        List<Object> values = redisTemplate.opsForValue().multiGet(keys);

        Map<String, Long> result = new HashMap<>();
        List<String> missingIds = new ArrayList<>();

        for (int i = 0; i < distinctIds.size(); i++) {
            String postId = distinctIds.get(i);
            Object val = (values != null && i < values.size()) ? values.get(i) : null;
            Long count = parseCount(val);
            if (count != null) {
                result.put(postId, count);
            } else {
                missingIds.add(postId);
            }
        }

        if (!missingIds.isEmpty()) {
            Map<String, Long> dbCounts = postLikeRepository.countBatch(missingIds);
            for (String missingId : missingIds) {
                long count = dbCounts.getOrDefault(missingId, 0L);
                result.put(missingId, count);
                redisTemplate.opsForValue().set(LIKE_COUNT_PREFIX + missingId, count, countCacheTtl);
            }
        }

        return result;
    }

    @Transactional(readOnly = true)
    public Set<String> getLikedPostIds(String userId, Collection<String> postIds) {
        if (userId == null || postIds == null || postIds.isEmpty()) {
            return Collections.emptySet();
        }
        return postLikeRepository.findLikedPostIds(userId, postIds);
    }

    @Transactional(readOnly = true)
    public boolean isLikedByUser(String postId, String userId) {
        if (postId == null || userId == null) {
            return false;
        }
        return postLikeRepository.isLikedByUser(postId, userId);
    }

    @Transactional
    public void cleanupPostLikes(String postId) {
        postLikeRepository.deleteAllByPostId(postId);
        redisTemplate.delete(LIKE_COUNT_PREFIX + postId);
    }

    @Transactional
    public void cleanupCommentLikes(String commentId) {
        commentLikeRepository.deleteAllByCommentId(commentId);
        redisTemplate.delete(COMMENT_LIKE_COUNT_PREFIX + commentId);
    }

    @Transactional
    public void cleanupCommentLikesBatch(Collection<String> commentIds) {
        if (commentIds == null || commentIds.isEmpty()) {
            return;
        }
        commentLikeRepository.deleteAllByCommentIds(commentIds);
        List<String> keys = commentIds.stream()
                .map(id -> COMMENT_LIKE_COUNT_PREFIX + id)
                .toList();
        redisTemplate.delete(keys);
    }

    private Long parseCount(Object val) {
        if (val == null) {
            return null;
        }
        if (val instanceof Number n) {
            return Math.max(0, n.longValue());
        }
        if (val instanceof String s) {
            try {
                return Math.max(0, Long.parseLong(s));
            } catch (NumberFormatException ignored) {}
        }
        return null;
    }
}
