package com.facebookmini.search.kafka;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.event.PostSearchAction;
import com.facebookmini.common.event.PostSearchEvent;
import com.facebookmini.search.document.PostDocument;
import com.facebookmini.search.repository.PostSearchRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;

import java.time.Instant;

@Service
@RequiredArgsConstructor
@Slf4j
public class PostSearchConsumer {

    private final PostSearchRepository postSearchRepository;

    @KafkaListener(topics = KafkaTopicConstants.POST_SEARCH, groupId = "search-service-group")
    public void consumePostEvent(PostSearchEvent event) {
        log.info("Nhận được sự kiện PostSearchEvent: action={}, postId={}", event.action(), event.postId());

        if (PostSearchAction.CREATED.equals(event.action())) {
            PostDocument doc = PostDocument.builder()
                    .id(event.postId())
                    .userId(event.userId())
                    .authorName(event.authorName())
                    .authorAvatarUrl(event.authorAvatarUrl())
                    .mediaUrls(event.mediaUrls())
                    .content(event.content())
                    .visibility(event.visibility())
                    .createdAt(event.timestamp() != null ? event.timestamp() : Instant.now())
                    .build();
            postSearchRepository.save(doc);
            log.info("Đã đồng bộ bài viết mới vào Elasticsearch: {}", event.postId());

        } else if (PostSearchAction.UPDATED.equals(event.action())) {
            postSearchRepository.findById(event.postId()).ifPresentOrElse(existingDoc -> {
                if (event.content() != null) {
                    existingDoc.setContent(event.content());
                }
                if (event.visibility() != null) {
                    existingDoc.setVisibility(event.visibility());
                }
                if (event.authorName() != null) {
                    existingDoc.setAuthorName(event.authorName());
                }
                if (event.authorAvatarUrl() != null) {
                    existingDoc.setAuthorAvatarUrl(event.authorAvatarUrl());
                }
                if (event.mediaUrls() != null) {
                    existingDoc.setMediaUrls(event.mediaUrls());
                }
                postSearchRepository.save(existingDoc);
                log.info("Đã cập nhật bài viết trong Elasticsearch: {}", event.postId());
            }, () -> {
                PostDocument doc = PostDocument.builder()
                        .id(event.postId())
                        .userId(event.userId())
                        .authorName(event.authorName())
                        .authorAvatarUrl(event.authorAvatarUrl())
                        .mediaUrls(event.mediaUrls())
                        .content(event.content())
                        .visibility(event.visibility())
                        .createdAt(event.timestamp() != null ? event.timestamp() : Instant.now())
                        .build();
                postSearchRepository.save(doc);
                log.info("Đã tạo mới bài viết được cập nhật vào Elasticsearch: {}", event.postId());
            });

        } else if (PostSearchAction.DELETED.equals(event.action())) {
            postSearchRepository.deleteById(event.postId());
            log.info("Đã xóa bài viết khỏi Elasticsearch: {}", event.postId());
        }
    }
}
