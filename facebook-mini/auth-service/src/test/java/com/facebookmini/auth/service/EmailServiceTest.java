package com.facebookmini.auth.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import java.util.Objects;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmailServiceTest {

    @Mock
    private JavaMailSender mailSender;

    @Test
    @DisplayName("SmtpEmailService sendPasswordResetOtp sends email with correct parameters")
    void testSmtpSendPasswordResetOtp() {
        SmtpEmailService smtpService = new SmtpEmailService(mailSender, "noreply@fbmini.com");

        smtpService.sendPasswordResetOtp("user@example.com", "123456", 15);

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());

        SimpleMailMessage msg = captor.getValue();
        assertEquals("user@example.com", Objects.requireNonNull(msg.getTo())[0]);
        assertEquals("noreply@fbmini.com", msg.getFrom());
        assertTrue(Objects.requireNonNull(msg.getSubject()).contains("Khôi phục mật khẩu"));
        assertTrue(Objects.requireNonNull(msg.getText()).contains("123456"));
    }

    @Test
    @DisplayName("SmtpEmailService sendAccountVerificationOtp sends email with correct parameters")
    void testSmtpSendAccountVerificationOtp() {
        SmtpEmailService smtpService = new SmtpEmailService(mailSender, "noreply@fbmini.com");

        smtpService.sendAccountVerificationOtp("newuser@example.com", "654321", 30);

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());

        SimpleMailMessage msg = captor.getValue();
        assertEquals("newuser@example.com", Objects.requireNonNull(msg.getTo())[0]);
        assertEquals("noreply@fbmini.com", msg.getFrom());
        assertTrue(Objects.requireNonNull(msg.getSubject()).contains("Kích hoạt tài khoản"));
        assertTrue(Objects.requireNonNull(msg.getText()).contains("654321"));
    }

    @Test
    @DisplayName("SmtpEmailService gracefully catches exceptions when mail server fails")
    void testSmtpSendFailureGraceful() {
        SmtpEmailService smtpService = new SmtpEmailService(mailSender, "noreply@fbmini.com");
        doThrow(new MailSendException("SMTP connection error")).when(mailSender).send(any(SimpleMailMessage.class));

        assertDoesNotThrow(() ->
                smtpService.sendPasswordResetOtp("user@example.com", "123456", 15)
        );
    }

    @Test
    @DisplayName("LoggingEmailService runs successfully without exceptions")
    void testLoggingEmailService() {
        LoggingEmailService loggingService = new LoggingEmailService();

        assertDoesNotThrow(() ->
                loggingService.sendPasswordResetOtp("user@example.com", "123456", 15)
        );
        assertDoesNotThrow(() ->
                loggingService.sendAccountVerificationOtp("user@example.com", "654321", 30)
        );
    }
}
