package com.facebookmini.post.service;

import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.dto.CursorPagedResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.event.PostSearchAction;
import com.facebookmini.common.event.PostSearchEvent;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.util.Pageables;
import com.facebookmini.post.client.FriendshipClient;
import com.facebookmini.post.constant.PostConstants;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.dto.CreatePostRequest;
import com.facebookmini.post.dto.FeedCursor;
import com.facebookmini.post.dto.PostResponse;
import com.facebookmini.post.dto.TrendingHashtagResponse;
import com.facebookmini.post.dto.UpdatePostRequest;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostVisibility;
import com.facebookmini.post.repository.PostRepository;
import com.facebookmini.post.util.FeedCursorHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class PostService {

    private final PostRepository postRepository;
    private final PostSupportService postSupportService;
    private final PostLikeService postLikeService;
    private final PostCommentService postCommentService;
    private final RedisTemplate<String, Object> redisTemplate;
    private final FriendshipClient friendshipClient;

    private static final String FEED_CACHE_PREFIX = RedisCacheConstants.FEED_CACHE_PREFIX;
    private static final String FEED_VERSION_PREFIX = RedisCacheConstants.FEED_VERSION_PREFIX;
    private static final String TRENDING_HASHTAGS_CACHE_PREFIX = "posts:trending_hashtags:limit:";
    private static final Duration TRENDING_HASHTAGS_TTL = Duration.ofMinutes(5);
    private static final int TRENDING_SCAN_LIMIT = 500;
    private static final Pattern HASHTAG_PATTERN = Pattern.compile("(?<![\\p{L}\\p{N}_])#([\\p{L}\\p{N}_]{2,40})");

    @Value("${application.cache.feed-ttl:60s}")
    private Duration feedCacheTtl;

    @Transactional
    public void deletePost(String postId, String currentUserId) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        if (!post.getUserId().equals(currentUserId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }

        // 1. Soft delete chính bài viết
        postRepository.softDelete(postId, currentUserId);

        // 2. Cascade soft delete tất cả bình luận và dọn dẹp lượt thích
        postCommentService.cleanupCommentsForPost(postId, currentUserId);
        postLikeService.cleanupPostLikes(postId);

        // 3. Đồng bộ xóa tìm kiếm sang Elasticsearch qua Outbox Event
        var event = new PostSearchEvent(
                postId,
                currentUserId,
                null,
                null,
                PostSearchAction.DELETED,
                Instant.now()
        );
        postSupportService.saveOutboxEvent(postId, OutboxEventType.POST_SEARCH, event);

        // 4. Invalidate Feed Cache
        evictFeedCacheForAuthor(currentUserId);
    }

    @Transactional
    public void deletePostByAdmin(String postId, String adminId) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        // 1. Soft delete bài viết bởi admin
        postRepository.softDelete(postId, adminId);

        // 2. Cascade soft delete tất cả bình luận và dọn dẹp lượt thích
        postCommentService.cleanupCommentsForPost(postId, adminId);
        postLikeService.cleanupPostLikes(postId);

        // 3. Đồng bộ xóa tìm kiếm sang Elasticsearch qua Outbox Event
        var event = new PostSearchEvent(
                postId,
                post.getUserId(),
                null,
                null,
                PostSearchAction.DELETED,
                Instant.now()
        );
        postSupportService.saveOutboxEvent(postId, OutboxEventType.POST_SEARCH, event);

        // 4. Invalidate Feed Cache của tác giả
        evictFeedCacheForAuthor(post.getUserId());
    }

    @Transactional(readOnly = true)
    public PagedResponse<PostResponse> getAllPostsForAdmin(int page, int size) {
        PageRequest pageRequest = Pageables.of(page, size, org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Direction.DESC, "createdAt"));
        Page<Post> dbPage = postRepository.findAll(pageRequest);
        List<PostResponse> content = enrichPosts(dbPage.getContent(), null);
        return new PagedResponse<>(
                content,
                dbPage.getNumber(),
                dbPage.getSize(),
                dbPage.getTotalElements(),
                dbPage.getTotalPages(),
                dbPage.isLast()
        );
    }

    @Transactional
    public PostResponse createPost(String currentUserId, CreatePostRequest request) {
        if (!request.hasContent()) {
            throw new BusinessException(ErrorCode.POST_CONTENT_EMPTY);
        }

        Post post = new Post();
        post.setUserId(currentUserId);
        post.setContent(request.content() != null ? request.content().trim() : "");
        post.setVisibility(request.visibility());

        if (request.mediaUrls() != null) {
            post.setMediaUrls(request.mediaUrls());
        }

        Post savedPost = postRepository.save(post);

        AuthorSummary author = postSupportService.resolveAuthorSummary(currentUserId);

        var event = new PostSearchEvent(
                savedPost.getId(),
                savedPost.getUserId(),
                author.displayName(),
                author.avatarUrl(),
                savedPost.getMediaUrls(),
                savedPost.getContent(),
                savedPost.getVisibility().name(),
                PostSearchAction.CREATED,
                savedPost.getCreatedAt()
        );
        postSupportService.saveOutboxEvent(savedPost.getId(), OutboxEventType.POST_SEARCH, event);

        evictFeedCacheForAuthor(currentUserId);
        if (savedPost.getContent() != null && savedPost.getContent().contains("#")) {
            evictTrendingHashtagsCache();
        }

        return PostResponse.from(savedPost, author, 0L, 0L, false);
    }

    @Transactional
    public PostResponse updatePost(String postId, String currentUserId, UpdatePostRequest dto) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        if (!post.getUserId().equals(currentUserId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }

        // Nếu client truyền giá trị mới thì cập nhật, nếu null thì bảo toàn dữ liệu hiện có của bài viết
        String newContent = (dto.content() != null) ? dto.content().trim() : post.getContent();
        List<String> newMedia = (dto.mediaUrls() != null) ? dto.mediaUrls() : post.getMediaUrls();

        if (!hasPostContent(newContent, newMedia)) {
            throw new BusinessException(ErrorCode.POST_CONTENT_EMPTY);
        }

        boolean contentChanged = !Objects.equals(post.getContent(), newContent != null ? newContent : "");
        boolean mediaChanged = !Objects.equals(post.getMediaUrls(), newMedia != null ? newMedia : Collections.emptyList());
        boolean visibilityChanged = dto.visibility() != null && post.getVisibility() != dto.visibility();

        if (contentChanged || mediaChanged || visibilityChanged) {
            post.setEdited(true);
        }

        post.setContent(newContent != null ? newContent : "");
        if (dto.visibility() != null) {
            post.setVisibility(dto.visibility());
        }
        post.setMediaUrls(newMedia != null ? newMedia : Collections.emptyList());

        Post savedPost = postRepository.save(post);

        AuthorSummary author = postSupportService.resolveAuthorSummary(currentUserId);

        var event = new PostSearchEvent(
                savedPost.getId(),
                savedPost.getUserId(),
                author.displayName(),
                author.avatarUrl(),
                savedPost.getMediaUrls(),
                savedPost.getContent(),
                savedPost.getVisibility().name(),
                PostSearchAction.UPDATED,
                savedPost.getCreatedAt()
        );
        postSupportService.saveOutboxEvent(savedPost.getId(), OutboxEventType.POST_SEARCH, event);

        evictFeedCacheForAuthor(currentUserId);

        long likesCount = postLikeService.getLikesCount(postId);
        long commentsCount = postCommentService.getCommentsCount(postId);
        boolean isLikedByMe = postLikeService.isLikedByUser(postId, currentUserId);

        return PostResponse.from(savedPost, author, likesCount, commentsCount, isLikedByMe);
    }

    @Transactional(readOnly = true)
    @SuppressWarnings("unchecked")
    public CursorPagedResponse<PostResponse> getNewsFeed(String currentUserId, String cursor, int size) {
        int limit = Math.max(PostConstants.MIN_FEED_SIZE, Math.min(size, PostConstants.MAX_FEED_SIZE));
        int queryLimit = limit + 1; // Lấy dư 1 phần tử để xác định hasMore mà không cần countQuery

        long version = getFeedVersion(currentUserId);
        String cursorKey = (cursor != null && !cursor.isBlank()) ? cursor.trim() : PostConstants.INITIAL_FEED_CURSOR;
        String cacheKey = FEED_CACHE_PREFIX + currentUserId + ":v" + version
                + ":c:" + cursorKey + ":size:" + limit;

        // 1. Kiểm tra trong Redis (Cache Hit)
        Object cached = redisTemplate.opsForValue().get(cacheKey);
        if (cached instanceof CursorPagedResponse<?> cursorResponse) {
            return (CursorPagedResponse<PostResponse>) cursorResponse;
        }

        // 2. Phân giải cursor (nếu có)
        FeedCursor feedCursor = FeedCursorHelper.decode(cursor);

        // 3. Truy vấn PostgreSQL qua Keyset Cursor Pagination
        List<Post> dbPosts;
        if (feedCursor == null) {
            dbPosts = postRepository.getNewsFeedFirstPage(currentUserId, queryLimit);
        } else {
            dbPosts = postRepository.getNewsFeedNextPage(
                    currentUserId,
                    feedCursor.createdAt(),
                    feedCursor.id(),
                    queryLimit
            );
        }

        boolean hasMore = dbPosts.size() > limit;
        List<Post> postsToReturn = hasMore ? dbPosts.subList(0, limit) : dbPosts;

        // 4. Sinh con trỏ nextCursor từ bài viết cuối cùng
        String nextCursor = null;
        if (hasMore && !postsToReturn.isEmpty()) {
            Post lastPost = postsToReturn.get(postsToReturn.size() - 1);
            nextCursor = FeedCursorHelper.encode(lastPost.getCreatedAt(), lastPost.getId());
        }

        // 5. Làm giàu dữ liệu bài viết (Author, Likes, Comments, isLikedByMe)
        List<PostResponse> postResponses = enrichPosts(postsToReturn, currentUserId);
        CursorPagedResponse<PostResponse> response = CursorPagedResponse.of(
                postResponses,
                nextCursor,
                hasMore,
                limit
        );

        // 6. Ghi DTO vào Redis với TTL cấu hình
        redisTemplate.opsForValue().set(cacheKey, response, feedCacheTtl);

        return response;
    }

    @Transactional(readOnly = true)
    public PostResponse getPostById(String postId, String currentUserId) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        postSupportService.validatePostVisibility(post, currentUserId);

        return enrichPosts(List.of(post), currentUserId).getFirst();
    }

    @Transactional(readOnly = true)
    public PostResponse getPostByIdForAdmin(String postId) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.POST_NOT_FOUND));

        return enrichPosts(List.of(post), null).getFirst();
    }

    @Transactional(readOnly = true)
    public PagedResponse<PostResponse> getUserPosts(String targetUserId, String currentUserId, int page, int size) {
        if (targetUserId == null || targetUserId.isBlank()) {
            throw new BusinessException(ErrorCode.USER_NOT_FOUND);
        }
        PageRequest pageRequest = Pageables.of(page, size);

        // 1. Khách vãng lai (chưa đăng nhập) -> chỉ lấy bài viết công khai (PUBLIC), tối ưu hiệu năng không cần JOIN friend cache
        if (currentUserId == null || currentUserId.isBlank()) {
            Page<Post> dbPage = postRepository.findByUserIdAndVisibilityOrderByCreatedAtDesc(
                    targetUserId, PostVisibility.PUBLIC, pageRequest
            );
            List<PostResponse> content = enrichPosts(dbPage.getContent(), null);
            return new PagedResponse<>(
                    content,
                    dbPage.getNumber(),
                    dbPage.getSize(),
                    dbPage.getTotalElements(),
                    dbPage.getTotalPages(),
                    dbPage.isLast()
            );
        }

        // 2. Người dùng đã đăng nhập xem hồ sơ người khác -> kiểm tra quan hệ Chặn
        if (!currentUserId.equals(targetUserId)) {
            if (friendshipClient.isBlocked(currentUserId, targetUserId)) {
                throw new BusinessException(ErrorCode.TARGET_USER_BLOCKED);
            }
        }

        // 3. Người dùng đã đăng nhập -> truy vấn bài viết theo quan hệ (bản thân / bạn bè / công khai)
        Page<Post> dbPage = postRepository.getUserPosts(targetUserId, currentUserId, pageRequest);

        List<PostResponse> content = enrichPosts(dbPage.getContent(), currentUserId);
        return new PagedResponse<>(
                content,
                dbPage.getNumber(),
                dbPage.getSize(),
                dbPage.getTotalElements(),
                dbPage.getTotalPages(),
                dbPage.isLast()
        );
    }

    private List<PostResponse> enrichPosts(List<Post> posts, String currentUserId) {
        if (posts == null || posts.isEmpty()) {
            return Collections.emptyList();
        }

        Set<String> authorIds = posts.stream()
                .map(Post::getUserId)
                .collect(Collectors.toSet());
        List<String> postIds = posts.stream()
                .map(Post::getId)
                .toList();

        Map<String, AuthorSummary> authorMap = postSupportService.resolveAuthorMap(authorIds);
        Map<String, Long> likesCountMap = postLikeService.getLikesCounts(postIds);
        Map<String, Long> commentsCountMap = postCommentService.getCommentsCounts(postIds);
        Set<String> likedPostIds = postLikeService.getLikedPostIds(currentUserId, postIds);

        return posts.stream().map(post -> {
            AuthorSummary author = authorMap.getOrDefault(
                    post.getUserId(),
                    AuthorSummary.defaultFor(post.getUserId())
            );
            long likesCount = likesCountMap.getOrDefault(post.getId(), 0L);
            long commentsCount = commentsCountMap.getOrDefault(post.getId(), 0L);
            boolean isLikedByMe = likedPostIds.contains(post.getId());

            return PostResponse.from(post, author, likesCount, commentsCount, isLikedByMe);
        }).toList();
    }

    private void evictFeedCacheForAuthor(String authorId) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    executeFeedCacheEviction(authorId);
                }
            });
        } else {
            executeFeedCacheEviction(authorId);
        }
    }

    private void executeFeedCacheEviction(String authorId) {
        redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + authorId);
    }

    private long getFeedVersion(String userId) {
        Object val = redisTemplate.opsForValue().get(FEED_VERSION_PREFIX + userId);
        if (val instanceof Number n) {
            return n.longValue();
        }
        if (val instanceof String s) {
            try {
                return Long.parseLong(s);
            } catch (NumberFormatException ignored) {}
        }

        return 0L;
    }

    @Transactional(readOnly = true)
    @SuppressWarnings("unchecked")
    public List<TrendingHashtagResponse> getTrendingHashtags(int limit) {
        int safeLimit = Math.max(1, Math.min(limit, 20));
        String cacheKey = TRENDING_HASHTAGS_CACHE_PREFIX + safeLimit;

        try {
            Object cached = redisTemplate.opsForValue().get(cacheKey);
            if (cached instanceof List<?> cachedList && !cachedList.isEmpty()) {
                return (List<TrendingHashtagResponse>) cachedList;
            }
        } catch (Exception ignored) {
            // Fail-open nếu Redis gặp sự cố
        }

        List<String> contents = postRepository.findRecentPublicPostContentsWithHashtags(TRENDING_SCAN_LIMIT);
        Map<String, Long> tagCounts = new HashMap<>();
        Map<String, String> displayTags = new HashMap<>();

        if (contents != null) {
            for (String content : contents) {
                if (content == null || content.isBlank()) {
                    continue;
                }
                Set<String> seenInPost = new HashSet<>();
                Matcher matcher = HASHTAG_PATTERN.matcher(content);
                while (matcher.find()) {
                    String rawTag = matcher.group(1);
                    String normalized = rawTag.toLowerCase(Locale.ROOT);
                    if (seenInPost.add(normalized)) {
                        tagCounts.merge(normalized, 1L, Long::sum);
                        displayTags.putIfAbsent(normalized, "#" + rawTag);
                    }
                }
            }
        }

        List<TrendingHashtagResponse> result = tagCounts.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue(Comparator.reverseOrder())
                        .thenComparing(Map.Entry.comparingByKey()))
                .limit(safeLimit)
                .map(entry -> new TrendingHashtagResponse(displayTags.get(entry.getKey()), entry.getValue()))
                .toList();

        try {
            redisTemplate.opsForValue().set(cacheKey, result, TRENDING_HASHTAGS_TTL);
        } catch (Exception ignored) {
            // Fail-open
        }

        return result;
    }

    private void evictTrendingHashtagsCache() {
        try {
            redisTemplate.delete(TRENDING_HASHTAGS_CACHE_PREFIX + 6);
        } catch (Exception ignored) {
        }
    }

    private boolean hasPostContent(String content, List<String> mediaUrls) {
        return (content != null && !content.isBlank()) || (mediaUrls != null && !mediaUrls.isEmpty());
    }
}
