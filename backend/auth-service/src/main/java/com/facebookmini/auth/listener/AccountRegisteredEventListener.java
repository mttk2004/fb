package com.facebookmini.auth.listener;

import com.facebookmini.auth.event.AccountRegisteredEvent;
import com.facebookmini.auth.service.AuthService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Listener xử lý sự kiện AccountRegisteredEvent sau khi tài khoản được tạo thành công trong Database.
 * Tách biệt hoàn toàn khỏi AuthService để tuân thủ Single Responsibility Principle (SRP).
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class AccountRegisteredEventListener {

    private final AuthService authService;

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void handleAccountRegistered(AccountRegisteredEvent event) {
        log.info("Xử lý Domain Event gửi mã OTP kích hoạt tài khoản cho email: {}", event.email());
        try {
            authService.generateAndSendVerificationOtp(event.email());
        } catch (Exception e) {
            log.error("Không thể sinh hoặc gửi mã OTP kích hoạt tài khoản cho email: {}. Lỗi: {}",
                    event.email(), e.getMessage(), e);
        }
    }
}
