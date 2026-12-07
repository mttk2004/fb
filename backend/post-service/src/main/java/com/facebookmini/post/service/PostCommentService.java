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
import com.facebookmini.post.dto.AdminCommentResponse;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.dto.CommentCountProjection;
import com.facebookmini.post.dto.CommentResponse;
import com.facebookmini.post.dto.CreateCommentRequest;
import com.facebookmini.post.dto.ReplyCountProjection;
import com.facebookmini.post.dto.UpdateCommentRequest;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostComment;
import com.facebookmini.post.repository.PostCommentRepository;
import com.facebookmini.post.repository.PostRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class PostCommentService {

    private final PostRepository postRepository;
    private final PostCommentRepository postCommentRepository;
    private final PostLikeService postLikeService;
    private final PostSupportService postSupportService;
    private final RedisTemplate<String, Object> redisTemplate;

    private static final String COMMENT_COUNT_PREFIX = RedisCacheConstants.POST_COMMENT_COUNT_PREFIX;
    private static final String FEED_VERSION_PREFIX = RedisCacheConstants.FEED_VERSION_PREFIX;

    @Value("${application.cache.count-ttl:24h}")
    private Duration countCacheTtl;

    @Transactional
    public CommentResponse comment(String postId, String userId, CreateCommentRequest request) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        postSupportService.validatePostVisibility(post, userId);

        PostComment parentComment = null;
        if (request.parentId() != null && !request.parentId().isBlank()) {
            parentComment = postCommentRepository.findById(request.parentId())
                    .orElseThrow(() -> new BusinessException(ErrorCode.COMMENT_NOT_FOUND));

            if (!parentComment.getPostId().equals(postId)) {
                throw new BusinessException(ErrorCode.COMMENT_NOT_FOUND);
            }

            // Chỉ cho phép lồng 1 cấp độ: bình luận cha không được phép là một bình luận con
            if (parentComment.getParentId() != null) {
                throw new BusinessException(ErrorCode.COMMENT_DEPTH_EXCEEDED);
            }
        }

        var comment = new PostComment();
        comment.setPostId(postId);
        comment.setUserId(userId);
        comment.setContent(request.content());
        if (parentComment != null) {
            comment.setParentId(parentComment.getId());
        }
        var savedComment = postCommentRepository.save(comment);

        redisTemplate.delete(COMMENT_COUNT_PREFIX + postId);
        redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + userId);
        if (!post.getUserId().equals(userId)) {
            redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + post.getUserId());
        }

        AuthorSummary author = postSupportService.resolveAuthorSummary(userId);

        // 1. Thông báo cho chủ bài viết (nếu người bình luận không phải chủ bài)
        if (!post.getUserId().equals(userId)) {
            var event = new NotificationEvent(
                    post.getUserId(),
                    userId,
                    author.displayName(),
                    author.avatarUrl(),
                    NotificationType.COMMENT,
                    postId,
                    NotificationMessageConstants.formatComment(author.displayName())
            );
            postSupportService.saveOutboxEvent(post.getUserId(), OutboxEventType.NOTIFICATION, event);
        }

        // 2. Nếu là bình luận trả lời, thông báo cho tác giả của bình luận cha (nếu khác người bình luận và khác chủ bài viết)
        if (parentComment != null && !parentComment.getUserId().equals(userId) && !parentComment.getUserId().equals(post.getUserId())) {
            var replyEvent = new NotificationEvent(
                    parentComment.getUserId(),
                    userId,
                    author.displayName(),
                    author.avatarUrl(),
                    NotificationType.COMMENT,
                    postId,
                    NotificationMessageConstants.formatReplyComment(author.displayName())
            );
            postSupportService.saveOutboxEvent(parentComment.getUserId(), OutboxEventType.NOTIFICATION, replyEvent);
        }

        return CommentResponse.from(savedComment, author);
    }

    @Transactional
    public CommentResponse updateComment(String postId, String commentId, String userId, UpdateCommentRequest dto) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        postSupportService.validatePostVisibility(post, userId);

        var comment = postCommentRepository.findById(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.COMMENT_NOT_FOUND));

        if (!comment.getPostId().equals(postId)) {
            throw new BusinessException(ErrorCode.COMMENT_NOT_FOUND);
        }

        if (!comment.getUserId().equals(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }

        String newContent = (dto.content() != null) ? dto.content().trim() : "";
        if (!Objects.equals(comment.getContent(), newContent)) {
            comment.setEdited(true);
        }
        comment.setContent(newContent);
        var savedComment = postCommentRepository.save(comment);

        AuthorSummary author = postSupportService.resolveAuthorSummary(userId);

        return CommentResponse.from(savedComment, author);
    }

    @Transactional
    public void deleteComment(String postId, String commentId, String userId) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        var comment = postCommentRepository.findById(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.COMMENT_NOT_FOUND));

        if (!comment.getPostId().equals(postId)) {
            throw new BusinessException(ErrorCode.COMMENT_NOT_FOUND);
        }

        boolean isCommentAuthor = comment.getUserId().equals(userId);
        boolean isPostOwner = post.getUserId().equals(userId);
        if (!isCommentAuthor && !isPostOwner) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }

        // Chuẩn bị danh sách ID cần dọn likes (bao gồm chính comment này và các reply con nếu có)
        List<String> commentIdsToClean = new ArrayList<>();
        commentIdsToClean.add(commentId);
        if (comment.getParentId() == null) {
            List<String> childCommentIds = postCommentRepository.findIdsByParentId(commentId);
            if (!childCommentIds.isEmpty()) {
                commentIdsToClean.addAll(childCommentIds);
            }
        }

        // Dọn sạch likes trong DB và Redis theo batch trước khi soft delete
        postLikeService.cleanupCommentLikesBatch(commentIdsToClean);

        postCommentRepository.softDelete(commentId, userId);

        redisTemplate.delete(List.of(COMMENT_COUNT_PREFIX + postId));
        redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + userId);
        if (!isPostOwner) {
            redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + post.getUserId());
        }
    }

    @Transactional
    public void deleteCommentByAdmin(String postId, String commentId, String adminId) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        var comment = postCommentRepository.findById(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.COMMENT_NOT_FOUND));

        if (!comment.getPostId().equals(postId)) {
            throw new BusinessException(ErrorCode.COMMENT_NOT_FOUND);
        }

        // Chuẩn bị danh sách ID cần dọn likes (bao gồm chính comment này và các reply con nếu có)
        List<String> commentIdsToClean = new ArrayList<>();
        commentIdsToClean.add(commentId);
        if (comment.getParentId() == null) {
            List<String> childCommentIds = postCommentRepository.findIdsByParentId(commentId);
            if (!childCommentIds.isEmpty()) {
                commentIdsToClean.addAll(childCommentIds);
            }
        }

        // Dọn sạch likes trong DB và Redis theo batch trước khi soft delete
        postLikeService.cleanupCommentLikesBatch(commentIdsToClean);

        postCommentRepository.softDelete(commentId, adminId);

        redisTemplate.delete(List.of(COMMENT_COUNT_PREFIX + postId));
        redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + comment.getUserId());
        redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + post.getUserId());
        log.info("Admin {} đã xóa bình luận vi phạm: postId={}, commentId={}", adminId, postId, commentId);
    }

    @Transactional(readOnly = true)
    public List<AdminCommentResponse> getAllCommentsForAdmin(String postId) {
        if (!postRepository.existsById(postId)) {
            throw new BusinessException(ErrorCode.POST_NOT_FOUND);
        }

        Page<PostComment> commentPage = postCommentRepository
                .findByPostIdOrderByCreatedAtAsc(postId, org.springframework.data.domain.Pageable.unpaged());

        List<PostComment> allComments = commentPage.getContent();
        if (allComments.isEmpty()) {
            return Collections.emptyList();
        }

        Set<String> userIds = allComments.stream()
                .map(PostComment::getUserId)
                .collect(Collectors.toSet());
        Map<String, AuthorSummary> authorMap = postSupportService.resolveAuthorMap(userIds);

        Map<String, AdminCommentResponse> responseMap = new LinkedHashMap<>();
        for (PostComment c : allComments) {
            AuthorSummary author = authorMap.getOrDefault(c.getUserId(), AuthorSummary.defaultFor(c.getUserId()));
            responseMap.put(c.getId(), new AdminCommentResponse(
                    c.getId(),
                    c.getPostId(),
                    c.getUserId(),
                    c.getParentId(),
                    author,
                    c.getContent(),
                    0L,
                    c.getCreatedAt(),
                    new ArrayList<>()
            ));
        }

        List<AdminCommentResponse> roots = new ArrayList<>();
        for (PostComment c : allComments) {
            AdminCommentResponse resp = responseMap.get(c.getId());
            if (c.getParentId() == null) {
                roots.add(resp);
            } else {
                AdminCommentResponse parent = responseMap.get(c.getParentId());
                if (parent != null) {
                    parent.replies().add(resp);
                } else {
                    roots.add(resp);
                }
            }
        }

        return roots;
    }

    @Transactional(readOnly = true)
    public PagedResponse<CommentResponse> getComments(String postId, String viewerId, int page, int size) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        postSupportService.validatePostVisibility(post, viewerId);

        PageRequest pageRequest = Pageables.of(page, size);
        Page<PostComment> commentPage = postCommentRepository
                .findByPostIdAndParentIdIsNullOrderByCreatedAtAsc(postId, pageRequest);

        List<PostComment> comments = commentPage.getContent();
        if (comments.isEmpty()) {
            return PagedResponse.from(Page.empty(commentPage.getPageable()));
        }

        List<CommentResponse> content = enrichComments(comments, viewerId, true);

        return new PagedResponse<>(
                content,
                commentPage.getNumber(),
                commentPage.getSize(),
                commentPage.getTotalElements(),
                commentPage.getTotalPages(),
                commentPage.isLast()
        );
    }

    @Transactional(readOnly = true)
    public CommentResponse getComment(String postId, String commentId, String viewerId) {
        PostComment comment = postCommentRepository.findById(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.COMMENT_NOT_FOUND));

        if (!comment.getPostId().equals(postId)) {
            throw new BusinessException(ErrorCode.COMMENT_NOT_FOUND);
        }

        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        postSupportService.validatePostVisibility(post, viewerId);

        return enrichComments(List.of(comment), viewerId, true).getFirst();
    }

    @Transactional(readOnly = true)
    public PagedResponse<CommentResponse> getReplies(String postId, String commentId, String viewerId, int page, int size) {
        PostComment parentComment = postCommentRepository.findById(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.COMMENT_NOT_FOUND));

        if (!parentComment.getPostId().equals(postId)) {
            throw new BusinessException(ErrorCode.COMMENT_NOT_FOUND);
        }

        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        postSupportService.validatePostVisibility(post, viewerId);

        PageRequest pageRequest = Pageables.of(page, size);
        Page<PostComment> replyPage = postCommentRepository
                .findByParentIdOrderByCreatedAtAsc(commentId, pageRequest);

        List<PostComment> replies = replyPage.getContent();
        if (replies.isEmpty()) {
            return PagedResponse.from(Page.empty(replyPage.getPageable()));
        }

        List<CommentResponse> content = enrichComments(replies, viewerId, false);

        return new PagedResponse<>(
                content,
                replyPage.getNumber(),
                replyPage.getSize(),
                replyPage.getTotalElements(),
                replyPage.getTotalPages(),
                replyPage.isLast()
        );
    }

    private List<CommentResponse> enrichComments(List<PostComment> comments, String viewerId, boolean includeReplyCount) {
        if (comments == null || comments.isEmpty()) {
            return Collections.emptyList();
        }

        Set<String> userIds = comments.stream()
                .map(PostComment::getUserId)
                .collect(Collectors.toSet());

        Map<String, AuthorSummary> authorMap = postSupportService.resolveAuthorMap(userIds);

        List<String> commentIds = comments.stream().map(PostComment::getId).toList();
        Map<String, Long> replyCountMap = includeReplyCount
                ? postCommentRepository.countRepliesBatchByParentIds(commentIds).stream()
                        .collect(Collectors.toMap(ReplyCountProjection::getCommentId, ReplyCountProjection::getCount))
                : Collections.emptyMap();

        Map<String, Long> likesCountMap = postLikeService.getCommentLikesCounts(commentIds);
        Set<String> likedCommentIds = postLikeService.findLikedCommentIds(viewerId, commentIds);

        return comments.stream()
                .map(comment -> {
                    AuthorSummary author = authorMap.getOrDefault(
                            comment.getUserId(),
                            AuthorSummary.defaultFor(comment.getUserId())
                    );
                    long replyCount = replyCountMap.getOrDefault(comment.getId(), 0L);
                    long likesCount = likesCountMap.getOrDefault(comment.getId(), 0L);
                    boolean isLikedByMe = likedCommentIds.contains(comment.getId());
                    return CommentResponse.from(comment, author, replyCount, likesCount, isLikedByMe);
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public long getCommentsCount(String postId, String viewerId) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));
        postSupportService.validatePostVisibility(post, viewerId);
        return getCommentsCount(postId);
    }

    @Transactional(readOnly = true)
    public long getCommentsCount(String postId) {
        String key = COMMENT_COUNT_PREFIX + postId;
        Object val = redisTemplate.opsForValue().get(key);
        Long count = parseCount(val);
        if (count != null) {
            return count;
        }

        long dbCount = postCommentRepository.countByPostId(postId);
        redisTemplate.opsForValue().set(key, dbCount, countCacheTtl);
        return dbCount;
    }

    @Transactional(readOnly = true)
    public Map<String, Long> getCommentsCounts(Collection<String> postIds) {
        if (postIds == null || postIds.isEmpty()) {
            return Collections.emptyMap();
        }

        List<String> distinctIds = postIds.stream().distinct().toList();
        List<String> keys = distinctIds.stream().map(id -> COMMENT_COUNT_PREFIX + id).toList();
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
            List<CommentCountProjection> dbCounts = postCommentRepository.countBatchByPostIds(missingIds);
            Map<String, Long> dbMap = dbCounts.stream()
                    .collect(Collectors.toMap(CommentCountProjection::getPostId, CommentCountProjection::getCount));

            for (String missingId : missingIds) {
                long count = dbMap.getOrDefault(missingId, 0L);
                result.put(missingId, count);
                redisTemplate.opsForValue().set(COMMENT_COUNT_PREFIX + missingId, count, countCacheTtl);
            }
        }

        return result;
    }

    @Transactional
    public void cleanupCommentsForPost(String postId, String userId) {
        List<String> commentIds = postCommentRepository.findIdsByPostId(postId);
        if (!commentIds.isEmpty()) {
            postLikeService.cleanupCommentLikesBatch(commentIds);
        }
        postCommentRepository.softDeleteByPostId(postId, userId);
        redisTemplate.delete(COMMENT_COUNT_PREFIX + postId);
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
