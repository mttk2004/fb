package com.facebookmini.auth.config;

import com.facebookmini.auth.service.EmailService;
import com.facebookmini.auth.service.LoggingEmailService;
import com.facebookmini.auth.service.SmtpEmailService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mail.javamail.JavaMailSender;

@Configuration
public class EmailConfig {

    @Bean
    @ConditionalOnProperty(name = "spring.mail.host")
    public EmailService smtpEmailService(
            JavaMailSender mailSender,
            @Value("${spring.mail.username:noreply@facebookmini.com}") String fromEmail
    ) {
        return new SmtpEmailService(mailSender, fromEmail);
    }

    @Bean
    @ConditionalOnMissingBean(EmailService.class)
    public EmailService loggingEmailService() {
        return new LoggingEmailService();
    }
}
