package com.facebookmini.common.config;

import com.facebookmini.common.interceptor.InternalSecurityInterceptor;
import com.facebookmini.common.resolver.CurrentUserIdArgumentResolver;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.List;

@Configuration
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@ConditionalOnClass(WebMvcConfigurer.class)
public class CommonWebMvcConfig implements WebMvcConfigurer {

    @Value("${application.security.internal-secret:${INTERNAL_GATEWAY_SECRET:fb-mini-internal-secret-token-key-2026-very-secure}}")
    private String internalSecret;

    @Value("${application.security.internal-secret-enabled:true}")
    private boolean internalSecretEnabled;

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new CurrentUserIdArgumentResolver());
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new InternalSecurityInterceptor(internalSecret, internalSecretEnabled))
                .addPathPatterns("/api/**");
    }
}
