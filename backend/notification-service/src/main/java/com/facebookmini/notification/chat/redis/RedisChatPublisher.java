package com.facebookmini.notification.chat.redis;

import com.facebookmini.notification.chat.dto.ChatMessageResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class RedisChatPublisher {

    private final StringRedisTemplate stringRedisTemplate;
    private final ObjectMapper objectMapper;
    @Qualifier("chatTopic")
    private final ChannelTopic chatTopic;
    private final SimpMessagingTemplate messagingTemplate;

    public void publish(ChatMessageResponse response) {
        try {
            String json = objectMapper.writeValueAsString(response);
            stringRedisTemplate.convertAndSend(chatTopic.getTopic(), json);
            log.info("Đã phát tán chat message lên Redis Pub/Sub channel {}: convId={}, senderId={}, recipientId={}",
                    chatTopic.getTopic(), response.conversationId(), response.senderId(), response.recipientId());
        } catch (Exception e) {
            log.error("Lỗi khi publish chat message lên Redis Pub/Sub, fallback gửi trực tiếp local STOMP: {}", e.getMessage(), e);
            sendToLocalStomp(response);
        }
    }

    public void sendToLocalStomp(ChatMessageResponse response) {
        messagingTemplate.convertAndSend("/topic/user/" + response.recipientId() + "/chat", response);
        messagingTemplate.convertAndSend("/topic/user/" + response.senderId() + "/chat", response);
    }
}
