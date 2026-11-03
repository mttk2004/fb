package com.facebookmini.common.config;

import com.facebookmini.common.interceptor.InternalSecurityInterceptor;
import com.facebookmini.common.resolver.CurrentUserIdArgumentResolver;
import jakarta.annotation.PostConstruct;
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

    @Value("${application.security.internal-secret:${INTERNAL_GATEWAY_SECRET:}}")
    private String internalSecret;

    @Value("${application.security.internal-secret-enabled:true}")
    private boolean internalSecretEnabled;

    @PostConstruct
    public void validateInternalSecret() {
        if (internalSecretEnabled && (internalSecret == null || internalSecret.isBlank())) {
            throw new IllegalStateException(
                    "Lỗi bảo mật nghiêm trọng: Biến môi trường INTERNAL_GATEWAY_SECRET (hoặc thuộc tính application.security.internal-secret) chưa được cấu hình. " +
                    "Ứng dụng từ chối khởi động để tránh rủi ro an ninh!"
            );
        }
    }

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
