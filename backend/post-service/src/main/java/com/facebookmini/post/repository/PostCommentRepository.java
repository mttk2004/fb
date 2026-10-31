package com.facebookmini.post.repository;

import com.facebookmini.post.dto.CommentCountProjection;
import com.facebookmini.post.dto.ReplyCountProjection;
import com.facebookmini.post.entity.PostComment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface PostCommentRepository extends JpaRepository<PostComment, String> {
    /**
     * Soft delete bình luận và toàn bộ bình luận trả lời (con) trỏ vào nó
     * để tránh lỗi orphan replies ("bình luận mồ côi").
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
        UPDATE PostComment c
        SET c.deleted = true, c.deletedAt = CURRENT_TIMESTAMP, c.deletedBy = :userId
        WHERE (c.id = :commentId OR c.parentId = :commentId) AND c.deleted = false
    """)
    void softDelete(
            @Param("commentId") String commentId, @Param("userId") String userId
    );

    /**
     * Soft delete toàn bộ bình luận của một bài viết khi bài viết bị xóa.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
        UPDATE PostComment c
        SET c.deleted = true, c.deletedAt = CURRENT_TIMESTAMP, c.deletedBy = :userId
        WHERE c.postId = :postId AND c.deleted = false
    """)
    void softDeleteByPostId(
            @Param("postId") String postId, @Param("userId") String userId
    );

    // Lấy danh sách bình luận chưa xóa của một bài viết (sắp xếp từ cũ đến mới)
    Page<PostComment> findByPostIdOrderByCreatedAtAsc(String postId, Pageable pageable);

    // Lấy danh sách bình luận gốc (parent_id IS NULL) chưa xóa của một bài viết (sắp xếp từ cũ đến mới)
    Page<PostComment> findByPostIdAndParentIdIsNullOrderByCreatedAtAsc(String postId, Pageable pageable);

    // Lấy danh sách câu trả lời của một bình luận cha (sắp xếp từ cũ đến mới)
    Page<PostComment> findByParentIdOrderByCreatedAtAsc(String parentId, Pageable pageable);

    // Batch đếm số lượng câu trả lời theo danh sách parentId
    @Query("""
        SELECT c.parentId AS commentId, COUNT(c) AS count
        FROM PostComment c
        WHERE c.parentId IN :parentIds
        GROUP BY c.parentId
    """)
    List<ReplyCountProjection> countRepliesBatchByParentIds(@Param("parentIds") Collection<String> parentIds);

    // Đếm số lượng bình luận chưa xóa (Hibernate tự động áp dụng @SQLRestriction("deleted = false"))
    long countByPostId(String postId);

    @Query("SELECT c.id FROM PostComment c WHERE c.postId = :postId")
    List<String> findIdsByPostId(@Param("postId") String postId);

    @Query("SELECT c.id FROM PostComment c WHERE c.parentId = :parentId")
    List<String> findIdsByParentId(@Param("parentId") String parentId);

    @Query("""
        SELECT c.postId AS postId, COUNT(c) AS count
        FROM PostComment c
        WHERE c.postId IN :postIds
        GROUP BY c.postId
    """)
    List<CommentCountProjection> countBatchByPostIds(@Param("postIds") Collection<String> postIds);
}
