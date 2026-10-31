package com.facebookmini.common.kafka;

import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.common.TopicPartition;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.kafka.core.KafkaOperations;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.CommonErrorHandler;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

@AutoConfiguration
@ConditionalOnClass({KafkaTemplate.class, CommonErrorHandler.class})
@ConditionalOnBean(KafkaOperations.class)
@Slf4j
public class KafkaConsumerConfig {

    @Bean
    @ConditionalOnMissingBean(CommonErrorHandler.class)
    public CommonErrorHandler kafkaErrorHandler(
            KafkaOperations<Object, Object> kafkaOperations
    ) {
        log.info("Cấu hình Kafka CommonErrorHandler với DeadLetterPublishingRecoverer (DLQ) và FixedBackOff retry");

        // Khi consumer gặp lỗi sau các lần retry, đẩy message vào topic .DLT
        DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(
                kafkaOperations,
                (record, ex) -> {
                    String dltTopic = record.topic() + ".DLT";
                    log.error("Chuyển message thất bại sang Dead Letter Queue (DLQ): topic={}, partition={}, offset={}, reason={}",
                            dltTopic, record.partition(), record.offset(), ex.getMessage());
                    return new TopicPartition(dltTopic, -1);
                }
        );

        // Retry 3 lần, mỗi lần cách nhau 1000ms
        DefaultErrorHandler errorHandler = new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 3L));

        // Phân loại các lỗi Poison Pill (không thể giải quyết bằng retry) để chuyển thẳng sang DLQ
        errorHandler.addNotRetryableExceptions(
                org.springframework.kafka.support.serializer.DeserializationException.class,
                com.fasterxml.jackson.core.JsonParseException.class,
                com.fasterxml.jackson.databind.JsonMappingException.class,
                org.apache.kafka.common.errors.SerializationException.class,
                IllegalArgumentException.class
        );

        return errorHandler;
    }
}
