package com.facebookmini.user.event;


import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.event.UserRegisteredEvent;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.repository.UserProfileRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.Locale;

@Component
@RequiredArgsConstructor
@Slf4j
public class UserRegisteredEventListener {

    private final UserProfileRepository userProfileRepository;

    @KafkaListener(topics = KafkaTopicConstants.USER_REGISTERED, groupId = "user-service-group")
    public void handleUserRegisteredEvent(UserRegisteredEvent event) {
        log.info("Kafka nhận được sự kiện đăng ký! userId: {}, username: {}",
                event.userId(), event.username());

        if (userProfileRepository.findByUserId(event.userId()).isPresent()) {
            log.info("Profile đã tồn tại cho userId: {}, bỏ qua để đảm bảo Idempotent", event.userId());
            return;
        }

        try {
            UserProfile profile = new UserProfile();
            profile.setUserId(event.userId());
            profile.setUsername(event.username() != null ? event.username().trim().toLowerCase(Locale.ROOT) : null);

            String rawName = event.fullName() != null && !event.fullName().isBlank()
                    ? event.fullName()
                    : event.username();
            profile.syncName(rawName, null, null);
            if (event.role() != null && !event.role().isBlank()) {
                profile.setRole(event.role());
            }

            userProfileRepository.save(profile);
            log.info("Đã tạo Profile mặc định cho userId: {}, username: {}, fullName: {}",
                    event.userId(), event.username(), profile.getFullName());
        } catch (DataIntegrityViolationException e) {
            log.warn("Profile cho userId: {} hoặc username: {} đã tồn tại hoặc được tạo đồng thời bởi luồng khác (Idempotency Safe)",
                    event.userId(), event.username());
        }
    }
}
