package com.facebookmini.auth.listener;

import com.facebookmini.auth.event.AccountRegisteredEvent;
import com.facebookmini.auth.service.AuthService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccountRegisteredEventListenerTest {

    @Mock
    private AuthService authService;

    @InjectMocks
    private AccountRegisteredEventListener listener;

    @Test
    @DisplayName("handleAccountRegistered should call authService.generateAndSendVerificationOtp")
    void testHandleAccountRegistered_success() {
        AccountRegisteredEvent event = new AccountRegisteredEvent("user@example.com");

        listener.handleAccountRegistered(event);

        verify(authService).generateAndSendVerificationOtp("user@example.com");
    }

    @Test
    @DisplayName("handleAccountRegistered should gracefully catch and log exception without rethrowing")
    void testHandleAccountRegistered_catchesExceptionGracefully() {
        AccountRegisteredEvent event = new AccountRegisteredEvent("fail@example.com");
        doThrow(new RuntimeException("Mail server unavailable"))
                .when(authService).generateAndSendVerificationOtp("fail@example.com");

        assertDoesNotThrow(() -> listener.handleAccountRegistered(event));
        verify(authService).generateAndSendVerificationOtp("fail@example.com");
    }
}
