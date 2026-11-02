package com.facebookmini.auth.security;

import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Collections;

@Component
@Slf4j
public class GoogleTokenVerifierImpl implements GoogleTokenVerifier {

    @Value("${application.oauth2.google.client-id:}")
    private String googleClientId;

    @Override
    public GoogleIdToken.Payload verify(String idTokenString) {
        if (googleClientId == null || googleClientId.isBlank()) {
            log.warn("Chưa cấu hình GOOGLE_CLIENT_ID trong application.yml hoặc biến môi trường");
            throw new BusinessException(ErrorCode.GOOGLE_AUTH_FAILED);
        }

        try {
            GoogleIdTokenVerifier verifier = new GoogleIdTokenVerifier.Builder(
                    new NetHttpTransport(),
                    GsonFactory.getDefaultInstance()
            )
                    .setAudience(Collections.singletonList(googleClientId.trim()))
                    .build();

            GoogleIdToken idToken = verifier.verify(idTokenString);
            if (idToken != null) {
                return idToken.getPayload();
            }
            log.warn("Google ID Token không hợp lệ hoặc đã hết hạn");
            return null;
        } catch (Exception e) {
            log.error("Lỗi khi xác thực Google ID Token với Google API: {}", e.getMessage());
            throw new BusinessException(ErrorCode.GOOGLE_AUTH_FAILED);
        }
    }
}
