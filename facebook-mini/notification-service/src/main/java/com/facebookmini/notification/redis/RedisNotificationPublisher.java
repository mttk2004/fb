package com.facebookmini.notification.redis;

import com.facebookmini.notification.dto.NotificationResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class RedisNotificationPublisher {

    private final StringRedisTemplate stringRedisTemplate;
    private final ObjectMapper objectMapper;
    private final ChannelTopic notificationTopic;
    private final SimpMessagingTemplate messagingTemplate;

    public void publish(NotificationResponse response) {
        try {
            String json = objectMapper.writeValueAsString(response);
            stringRedisTemplate.convertAndSend(notificationTopic.getTopic(), json);
            log.info("Đã phát tán notification lên Redis Pub/Sub channel {}: recipientId={}",
                    notificationTopic.getTopic(), response.recipientId());
        } catch (Exception e) {
            log.error("Lỗi khi publish lên Redis Pub/Sub, fallback gửi trực tiếp tới local STOMP: {}", e.getMessage(), e);
            String destination = "/topic/user/" + response.recipientId() + "/notifications";
            messagingTemplate.convertAndSend(destination, response);
        }
    }
}
