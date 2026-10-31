package com.facebookmini.notification.chat.redis;

import com.facebookmini.notification.chat.dto.ChatMessageResponse;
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
public class RedisChatSubscriber implements MessageListener {

    private final ObjectMapper objectMapper;
    private final SimpMessagingTemplate messagingTemplate;

    @Override
    public void onMessage(Message message, byte[] pattern) {
        try {
            String payload = new String(message.getBody(), StandardCharsets.UTF_8);
            ChatMessageResponse response = objectMapper.readValue(payload, ChatMessageResponse.class);

            // Bắn xuống WebSocket STOMP cục bộ cho cả người nhận và người gửi
            messagingTemplate.convertAndSend("/topic/user/" + response.recipientId() + "/chat", response);
            messagingTemplate.convertAndSend("/topic/user/" + response.senderId() + "/chat", response);

            log.info("Redis Pub/Sub chat relay -> Đã chuyển tiếp message xuống STOMP cho sender={} và recipient={}",
                    response.senderId(), response.recipientId());
        } catch (Exception e) {
            log.error("Lỗi khi xử lý chat message từ Redis Pub/Sub: {}", e.getMessage(), e);
        }
    }
}
