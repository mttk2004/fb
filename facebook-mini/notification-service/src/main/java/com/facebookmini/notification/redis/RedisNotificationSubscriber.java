package com.facebookmini.notification.redis;

import com.facebookmini.notification.dto.NotificationResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;

@Component
@RequiredArgsConstructor
@Slf4j
public class RedisNotificationSubscriber implements MessageListener {

    private final ObjectMapper objectMapper;
    private final SimpMessagingTemplate messagingTemplate;

    @Override
    public void onMessage(Message message, byte[] pattern) {
        try {
            String payload = new String(message.getBody(), StandardCharsets.UTF_8);
            NotificationResponse response = objectMapper.readValue(payload, NotificationResponse.class);

            // Bắn xuống WebSocket STOMP cục bộ của node hiện tại
            String destination = "/topic/user/" + response.recipientId() + "/notifications";
            messagingTemplate.convertAndSend(destination, response);

            log.info("Redis Pub/Sub relay -> Đã chuyển tiếp notification xuống STOMP cho user: {}", response.recipientId());
        } catch (Exception e) {
            log.error("Lỗi khi xử lý thông điệp từ Redis Pub/Sub: {}", e.getMessage(), e);
        }
    }
}
