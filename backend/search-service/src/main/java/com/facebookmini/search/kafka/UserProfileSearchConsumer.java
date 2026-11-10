package com.facebookmini.search.kafka;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.event.UserRegisteredEvent;
import com.facebookmini.search.document.PostDocument;
import com.facebookmini.search.document.UserDocument;
import com.facebookmini.search.repository.UserSearchRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.mapping.IndexCoordinates;
import org.springframework.data.elasticsearch.core.query.Criteria;
import org.springframework.data.elasticsearch.core.query.CriteriaQuery;
import org.springframework.data.elasticsearch.core.query.Query;
import org.springframework.data.elasticsearch.core.query.ScriptType;
import org.springframework.data.elasticsearch.core.query.UpdateQuery;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class UserProfileSearchConsumer {

    private final ElasticsearchOperations elasticsearchOperations;
    private final UserSearchRepository userSearchRepository;

    @KafkaListener(topics = KafkaTopicConstants.USER_REGISTERED, groupId = "search-service-user-register-group")
    public void consumeUserRegistered(UserRegisteredEvent event) {
        log.info("Nhận sự kiện UserRegisteredEvent trong search-service cho userId: {}, username: {}",
                event.userId(), event.username());

        String name = (event.fullName() != null && !event.fullName().isBlank())
                ? event.fullName().trim()
                : event.username();

        UserDocument doc = UserDocument.builder()
                .id(event.userId())
                .userId(event.userId())
                .username(event.username())
                .fullName(name)
                .avatarUrl(null)
                .isVerified(false)
                .isActive(true)
                .build();

        userSearchRepository.save(doc);
        log.info("Đã đồng bộ user mới vào Elasticsearch: id={}, username={}", event.userId(), event.username());
    }

    @KafkaListener(topics = KafkaTopicConstants.USER_PROFILE_UPDATED, groupId = "search-service-profile-group")
    public void consumeUserProfileUpdated(UserProfileUpdatedEvent event) {
        log.info("Nhận sự kiện UserProfileUpdatedEvent trong search-service cho userId: {}", event.userId());

        if (event.userId() == null || event.userId().isBlank()) {
            return;
        }

        // 1. Cập nhật thông tin tác giả trong các PostDocument của người dùng qua UpdateByQuery trực tiếp trên Elasticsearch
        Map<String, Object> params = new HashMap<>();
        StringBuilder script = new StringBuilder();
        if (event.displayName() != null && !event.displayName().isBlank()) {
            script.append("ctx._source.authorName = params.authorName;");
            params.put("authorName", event.displayName());
        }
        if (event.avatarUrl() != null) {
            script.append("ctx._source.authorAvatarUrl = params.authorAvatarUrl;");
            params.put("authorAvatarUrl", event.avatarUrl());
        }

        if (!params.isEmpty()) {
            Criteria criteria = new Criteria("userId").is(event.userId());
            Query query = new CriteriaQuery(criteria);
            UpdateQuery updateQuery = UpdateQuery.builder(query)
                    .withScript(script.toString())
                    .withScriptType(ScriptType.INLINE)
                    .withParams(params)
                    .build();

            IndexCoordinates index = elasticsearchOperations.getIndexCoordinatesFor(PostDocument.class);
            elasticsearchOperations.updateByQuery(updateQuery, index);
            log.info("Đã đồng bộ thông tin tác giả mới ({}, {}) cho bài viết của userId {} qua updateByQuery",
                    event.displayName(), event.avatarUrl(), event.userId());
        }

        // 2. Cập nhật thông tin trong UserDocument tương ứng trong Elasticsearch
        userSearchRepository.findById(event.userId()).ifPresentOrElse(userDoc -> {
            if (event.username() != null && !event.username().isBlank()) {
                userDoc.setUsername(event.username());
            }
            if (event.displayName() != null && !event.displayName().isBlank()) {
                userDoc.setFullName(event.displayName());
            }
            if (event.avatarUrl() != null) {
                userDoc.setAvatarUrl(event.avatarUrl());
            }
            if (event.isVerified() != null) {
                userDoc.setIsVerified(event.isVerified());
            }
            if (event.isActive() != null) {
                userDoc.setIsActive(event.isActive());
            }
            userSearchRepository.save(userDoc);
            log.info("Đã cập nhật UserDocument trong Elasticsearch cho userId: {}", event.userId());
        }, () -> {
            String username = (event.username() != null && !event.username().isBlank())
                    ? event.username()
                    : event.userId();

            UserDocument newDoc = UserDocument.builder()
                    .id(event.userId())
                    .userId(event.userId())
                    .username(username)
                    .fullName(event.displayName())
                    .avatarUrl(event.avatarUrl())
                    .isVerified(Boolean.TRUE.equals(event.isVerified()))
                    .isActive(event.isActive() != null ? event.isActive() : true)
                    .build();
            userSearchRepository.save(newDoc);
            log.info("Đã tạo mới UserDocument trong Elasticsearch khi nhận profile update: userId={}", event.userId());
        });
    }
}
