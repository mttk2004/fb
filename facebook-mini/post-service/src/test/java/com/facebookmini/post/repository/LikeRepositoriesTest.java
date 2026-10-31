package com.facebookmini.post.repository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LikeRepositoriesTest {

    @Mock
    private NamedParameterJdbcTemplate namedJdbcTemplate;

    private CommentLikeRepository commentLikeRepository;
    private PostLikeRepository postLikeRepository;

    @BeforeEach
    void setUp() {
        commentLikeRepository = new CommentLikeRepository(namedJdbcTemplate);
        postLikeRepository = new PostLikeRepository(namedJdbcTemplate);
    }

    @Test
    @DisplayName("CommentLikeRepository like and unlike should execute named query")
    void testCommentLike_likeAndUnlike() {
        when(namedJdbcTemplate.update(anyString(), anyMap())).thenReturn(1);

        assertTrue(commentLikeRepository.like("c1", "u1"));
        assertTrue(commentLikeRepository.unlike("c1", "u1"));

        verify(namedJdbcTemplate, times(2)).update(anyString(), anyMap());
    }

    @Test
    @DisplayName("CommentLikeRepository deleteAllByCommentIds should return 0 for empty collection")
    void testCommentLike_deleteAllByCommentIds_empty() {
        assertEquals(0, commentLikeRepository.deleteAllByCommentIds(null));
        assertEquals(0, commentLikeRepository.deleteAllByCommentIds(Collections.emptyList()));
        verifyNoInteractions(namedJdbcTemplate);
    }

    @Test
    @DisplayName("CommentLikeRepository deleteAllByCommentIds should use IN (:commentIds) clause")
    void testCommentLike_deleteAllByCommentIds_success() {
        when(namedJdbcTemplate.update(anyString(), anyMap())).thenReturn(3);

        int deleted = commentLikeRepository.deleteAllByCommentIds(List.of("c1", "c2", "c3"));
        assertEquals(3, deleted);

        ArgumentCaptor<String> sqlCaptor = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<Map<String, ?>> mapCaptor = ArgumentCaptor.forClass(Map.class);
        verify(namedJdbcTemplate).update(sqlCaptor.capture(), mapCaptor.capture());

        assertTrue(sqlCaptor.getValue().contains("IN (:commentIds)"));
        assertEquals(List.of("c1", "c2", "c3"), mapCaptor.getValue().get("commentIds"));
    }

    @Test
    @DisplayName("CommentLikeRepository countBatch should return empty map for empty ids")
    void testCommentLike_countBatch_empty() {
        assertTrue(commentLikeRepository.countBatch(null).isEmpty());
        assertTrue(commentLikeRepository.countBatch(Collections.emptyList()).isEmpty());
        verifyNoInteractions(namedJdbcTemplate);
    }

    @Test
    @DisplayName("CommentLikeRepository findLikedCommentIds should query with MapSqlParameterSource")
    void testCommentLike_findLikedCommentIds() {
        assertTrue(commentLikeRepository.findLikedCommentIds(null, List.of("c1")).isEmpty());
        assertTrue(commentLikeRepository.findLikedCommentIds("u1", null).isEmpty());

        when(namedJdbcTemplate.query(anyString(), any(MapSqlParameterSource.class), any(RowMapper.class)))
                .thenReturn(List.of("c1", "c2"));

        Set<String> result = commentLikeRepository.findLikedCommentIds("u1", List.of("c1", "c2", "c3"));
        assertEquals(Set.of("c1", "c2"), result);
    }

    @Test
    @DisplayName("PostLikeRepository countBatch should return empty map for empty ids")
    void testPostLike_countBatch_empty() {
        assertTrue(postLikeRepository.countBatch(null).isEmpty());
        assertTrue(postLikeRepository.countBatch(Collections.emptyList()).isEmpty());
        verifyNoInteractions(namedJdbcTemplate);
    }

    @Test
    @DisplayName("PostLikeRepository findLikedPostIds should query with MapSqlParameterSource")
    void testPostLike_findLikedPostIds() {
        assertTrue(postLikeRepository.findLikedPostIds(null, List.of("p1")).isEmpty());
        assertTrue(postLikeRepository.findLikedPostIds("u1", null).isEmpty());

        when(namedJdbcTemplate.query(anyString(), any(MapSqlParameterSource.class), any(RowMapper.class)))
                .thenReturn(List.of("p1"));

        Set<String> result = postLikeRepository.findLikedPostIds("u1", List.of("p1", "p2"));
        assertEquals(Set.of("p1"), result);
    }

    @Test
    @DisplayName("PostLikeRepository deleteAllByPostId and count should execute properly")
    void testPostLike_deleteAndCount() {
        when(namedJdbcTemplate.update(anyString(), anyMap())).thenReturn(1);
        when(namedJdbcTemplate.queryForObject(anyString(), anyMap(), eq(Long.class))).thenReturn(5L);

        assertEquals(1, postLikeRepository.deleteAllByPostId("p1"));
        assertEquals(5L, postLikeRepository.count("p1"));
    }
}
