package com.orbi.common.resolver;

import com.orbi.common.annotation.CurrentUserId;
import com.orbi.common.constant.SecurityConstants;
import com.orbi.common.exception.BusinessException;
import com.orbi.common.exception.ErrorCode;
import org.springframework.core.MethodParameter;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

public class CurrentUserIdArgumentResolver implements HandlerMethodArgumentResolver {

    @Override
    public boolean supportsParameter(MethodParameter parameter) {
        if (!parameter.hasParameterAnnotation(CurrentUserId.class)) {
            return false;
        }
        return parameter.getParameterType().equals(String.class);
    }

    @Override
    public Object resolveArgument(
            MethodParameter parameter,
            ModelAndViewContainer mavContainer,
            NativeWebRequest webRequest,
            WebDataBinderFactory binderFactory
    ) {
        String rawUserId = webRequest.getHeader(SecurityConstants.USER_ID_HEADER);
        CurrentUserId annotation = parameter.getParameterAnnotation(CurrentUserId.class);

        if (annotation != null && annotation.required() && (rawUserId == null || rawUserId.isBlank())) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }

        if (rawUserId == null || rawUserId.isBlank()) {
            return null;
        }

        return rawUserId.trim();
    }
}
