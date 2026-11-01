package com.facebookmini.auth.config;

import com.facebookmini.auth.service.EmailService;
import com.facebookmini.auth.service.LoggingEmailService;
import com.facebookmini.auth.service.SmtpEmailService;
import org.springframework.beans.factory.ObjectProvider;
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
            @Value("${spring.mail.host:}") String host,
            @Value("${spring.mail.username:}") String username,
            @Value("${spring.mail.password:}") String password,
            ObjectProvider<JavaMailSender> mailSenderProvider
    ) {
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (host == null || host.isBlank() || username == null || username.isBlank() || password == null || password.isBlank() || mailSender == null) {
            return new LoggingEmailService();
        }
        return new SmtpEmailService(mailSender, username);
    }

    @Bean
    @ConditionalOnMissingBean(EmailService.class)
    public EmailService loggingEmailService() {
        return new LoggingEmailService();
    }
}
