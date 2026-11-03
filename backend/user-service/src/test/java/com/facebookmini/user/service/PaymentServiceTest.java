package com.facebookmini.user.service;

import com.facebookmini.common.constant.AggregateTypeConstants;
import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.facebookmini.common.snowflake.SnowflakeIdGenerator;
import com.facebookmini.user.config.VNPayConfig;
import com.facebookmini.user.dto.PaymentCallbackResponse;
import com.facebookmini.user.entity.PaymentOrder;
import com.facebookmini.user.entity.UserOutboxEvent;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.repository.PaymentOrderRepository;
import com.facebookmini.user.repository.UserOutboxEventRepository;
import com.facebookmini.user.repository.UserProfileRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock
    private UserProfileRepository userProfileRepository;
    @Mock
    private PaymentOrderRepository paymentOrderRepository;
    @Mock
    private VNPayConfig vnPayConfig;
    @Mock
    private SnowflakeIdGenerator snowflakeIdGenerator;
    @Mock
    private UserOutboxEventRepository outboxEventRepository;
    @Mock
    private OutboxEventPublisherHelper outboxHelper;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private PaymentService paymentService;

    @Test
    @DisplayName("processMockPayment throws ALREADY_VERIFIED if user is already verified")
    void processMockPayment_alreadyVerified() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setIsVerified(true);

        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(profile));

        assertThatThrownBy(() -> paymentService.processMockPayment("user-1"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.ALREADY_VERIFIED));
    }

    @Test
    @DisplayName("processMockPayment activates badge and emits UserProfileUpdatedEvent with isVerified=true")
    void processMockPayment_success() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setUsername("kiet");
        profile.setFullName("Kiet Nguyen");
        profile.setAvatarUrl("https://example.com/avatar.png");
        profile.setIsVerified(false);

        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(profile));
        when(userProfileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        UserOutboxEvent outboxEvent = new UserOutboxEvent();
        when(outboxHelper.buildEvent(any(), eq(AggregateTypeConstants.USER), eq("user-1"), eq(OutboxEventType.USER_PROFILE_UPDATED), any()))
                .thenReturn(outboxEvent);

        PaymentCallbackResponse response = paymentService.processMockPayment("user-1");

        assertThat(response.success()).isTrue();
        assertThat(profile.getIsVerified()).isTrue();
        assertThat(profile.getVerifiedAt()).isNotNull();

        verify(paymentOrderRepository).save(any(PaymentOrder.class));
        verify(userProfileRepository).save(profile);
        verify(outboxEventRepository).save(outboxEvent);
        verify(eventPublisher).publishEvent(any(OutboxTriggerEvent.class));

        ArgumentCaptor<Object> payloadCaptor = ArgumentCaptor.forClass(Object.class);
        verify(outboxHelper).buildEvent(any(), eq(AggregateTypeConstants.USER), eq("user-1"), eq(OutboxEventType.USER_PROFILE_UPDATED), payloadCaptor.capture());

        assertThat(payloadCaptor.getValue()).isInstanceOf(UserProfileUpdatedEvent.class);
        UserProfileUpdatedEvent event = (UserProfileUpdatedEvent) payloadCaptor.getValue();
        assertThat(event.userId()).isEqualTo("user-1");
        assertThat(event.username()).isEqualTo("kiet");
        assertThat(event.isVerified()).isTrue();
    }
}
