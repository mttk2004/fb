package com.facebookmini.user.service;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.user.client.AuthInternalClient;
import com.facebookmini.user.client.PostInternalClient;
import com.facebookmini.user.dto.AdminPaymentOrderResponse;
import com.facebookmini.user.dto.AdminStatsResponse;
import com.facebookmini.user.dto.SendWarningRequest;
import com.facebookmini.user.dto.UserProfileResponse;
import com.facebookmini.user.entity.PaymentOrder;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.repository.PaymentOrderRepository;
import com.facebookmini.user.repository.UserProfileRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.kafka.core.KafkaTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminServiceImplTest {

    @Mock
    private UserProfileRepository userProfileRepository;

    @Mock
    private PaymentOrderRepository paymentOrderRepository;

    @Mock
    private PostInternalClient postInternalClient;

    @Mock
    private AuthInternalClient authInternalClient;

    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;

    @Mock
    private StringRedisTemplate stringRedisTemplate;

    @Mock
    private ValueOperations<String, String> valueOperations;

    @InjectMocks
    private AdminServiceImpl adminService;

    @Test
    @DisplayName("getStats should aggregate stats from repositories and clients")
    void getStats_success() {
        when(userProfileRepository.count()).thenReturn(100L);
        when(postInternalClient.getPostCount()).thenReturn(250L);
        when(paymentOrderRepository.countByStatus("SUCCESS")).thenReturn(15L);
        when(paymentOrderRepository.calculateTotalCompletedRevenue()).thenReturn(1500000L);

        AdminStatsResponse response = adminService.getStats();

        assertThat(response.totalUsers()).isEqualTo(100L);
        assertThat(response.totalPosts()).isEqualTo(250L);
        assertThat(response.totalVipOrders()).isEqualTo(15L);
        assertThat(response.totalRevenue()).isEqualTo(1500000L);
    }

    @Test
    @DisplayName("getUsers should return paged user profiles")
    void getUsers_success() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setUsername("kiettest");
        profile.setFullName("Kiet Test");
        profile.setCreatedAt(Instant.now());

        Page<UserProfile> page = new PageImpl<>(List.of(profile));
        when(userProfileRepository.findAll(any(PageRequest.class))).thenReturn(page);

        PagedResponse<UserProfileResponse> result = adminService.getUsers(0, 10);

        assertThat(result.content()).hasSize(1);
        assertThat(result.content().get(0).username()).isEqualTo("kiettest");
        verify(userProfileRepository).findAll(any(PageRequest.class));
    }

    @Test
    @DisplayName("updateUserStatus should lock user and set redis key when active is false")
    void updateUserStatus_lock_success() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setUsername("kiet");
        profile.setFullName("Kiet Nguyen");
        profile.setIsActive(true);

        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(profile));
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);

        adminService.updateUserStatus("user-1", false);

        assertThat(profile.getIsActive()).isFalse();
        verify(userProfileRepository).save(profile);
        verify(authInternalClient).updateUserStatus("user-1", false);
        verify(valueOperations).set(RedisCacheConstants.LOCKED_USER_PREFIX + "user-1", "true");

        ArgumentCaptor<UserProfileUpdatedEvent> eventCaptor = ArgumentCaptor.forClass(UserProfileUpdatedEvent.class);
        verify(kafkaTemplate).send(eq(KafkaTopicConstants.USER_PROFILE_UPDATED), eq("user-1"), eventCaptor.capture());
        assertThat(eventCaptor.getValue().isActive()).isFalse();
    }

    @Test
    @DisplayName("updateUserStatus should unlock user and delete redis key when active is true")
    void updateUserStatus_unlock_success() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setUsername("kiet");
        profile.setFullName("Kiet Nguyen");
        profile.setIsActive(false);

        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(profile));

        adminService.updateUserStatus("user-1", true);

        assertThat(profile.getIsActive()).isTrue();
        verify(userProfileRepository).save(profile);
        verify(authInternalClient).updateUserStatus("user-1", true);
        verify(stringRedisTemplate).delete(RedisCacheConstants.LOCKED_USER_PREFIX + "user-1");

        ArgumentCaptor<UserProfileUpdatedEvent> eventCaptor = ArgumentCaptor.forClass(UserProfileUpdatedEvent.class);
        verify(kafkaTemplate).send(eq(KafkaTopicConstants.USER_PROFILE_UPDATED), eq("user-1"), eventCaptor.capture());
        assertThat(eventCaptor.getValue().isActive()).isTrue();
    }

    @Test
    @DisplayName("updateUserStatus should throw USER_NOT_FOUND when user does not exist")
    void updateUserStatus_notFound() {
        when(userProfileRepository.findByUserId("non-existent")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> adminService.updateUserStatus("non-existent", false))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.USER_NOT_FOUND));

        verify(authInternalClient, never()).updateUserStatus(anyString(), anyBoolean());
    }

    @Test
    @DisplayName("updateUserStatus should propagate exception and not update Redis when authInternalClient fails")
    void updateUserStatus_authClientFails() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setIsActive(true);

        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(profile));
        doThrow(new BusinessException(ErrorCode.SERVICE_UNAVAILABLE))
                .when(authInternalClient).updateUserStatus("user-1", false);

        assertThatThrownBy(() -> adminService.updateUserStatus("user-1", false))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.SERVICE_UNAVAILABLE));

        verify(authInternalClient).updateUserStatus("user-1", false);
        verifyNoInteractions(stringRedisTemplate);
    }

    @Test
    @DisplayName("getPayments should return orders with user profile info")
    void getPayments_success() {
        PaymentOrder order = new PaymentOrder();
        order.setId("order-1");
        order.setUserId("user-1");
        order.setOrderCode(123456L);
        order.setAmount(BigDecimal.valueOf(99000));
        order.setStatus("SUCCESS");
        order.setCreatedAt(Instant.now());

        Page<PaymentOrder> ordersPage = new PageImpl<>(List.of(order));
        when(paymentOrderRepository.findAll(any(PageRequest.class))).thenReturn(ordersPage);

        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setUsername("kiettest");
        profile.setFullName("Kiet Test");

        when(userProfileRepository.findByUserIdIn(Set.of("user-1"))).thenReturn(List.of(profile));

        PagedResponse<AdminPaymentOrderResponse> result = adminService.getPayments(0, 10);

        assertThat(result.content()).hasSize(1);
        AdminPaymentOrderResponse res = result.content().get(0);
        assertThat(res.username()).isEqualTo("kiettest");
        assertThat(res.fullName()).isEqualTo("Kiet Test");
        assertThat(res.orderCode()).isEqualTo(123456L);
    }

    @Test
    @DisplayName("warnUser should send notification event to Kafka")
    void warnUser_success() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setUsername("spammer");

        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(profile));

        SendWarningRequest request = new SendWarningRequest("Vi phạm tiêu chuẩn cộng đồng");
        adminService.warnUser("user-1", request);

        ArgumentCaptor<NotificationEvent> eventCaptor = ArgumentCaptor.forClass(NotificationEvent.class);
        verify(kafkaTemplate).send(eq(KafkaTopicConstants.NOTIFICATION), eq("user-1"), eventCaptor.capture());

        NotificationEvent event = eventCaptor.getValue();
        assertThat(event.actionType()).isEqualTo(NotificationType.SYSTEM_WARNING);
        assertThat(event.content()).contains("Vi phạm tiêu chuẩn cộng đồng");
    }

    @Test
    @DisplayName("warnUser should throw USER_NOT_FOUND when user does not exist")
    void warnUser_notFound() {
        when(userProfileRepository.findByUserId("unknown")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> adminService.warnUser("unknown", new SendWarningRequest("reason")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.USER_NOT_FOUND));

        verify(kafkaTemplate, never()).send(anyString(), anyString(), any());
    }
}
