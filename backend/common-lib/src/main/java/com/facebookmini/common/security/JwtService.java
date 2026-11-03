package com.facebookmini.common.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.util.Date;

@Service
@ConditionalOnProperty(name = "application.security.jwt.secret-key")
public class JwtService {

    private static final long CLOCK_SKEW_SECONDS = 60L;

    @Value("${application.security.jwt.secret-key:${JWT_SECRET_KEY:}}")
    private String secretKey;

    @Value("${application.security.jwt.access-token-expiration:${application.security.jwt.expiration:900000}}")
    private long accessTokenExpiration;

    @Value("${application.security.jwt.refresh-token-expiration:604800000}")
    private long refreshTokenExpiration;

    private SecretKey signInKey;
    private JwtParser jwtParser;

    @PostConstruct
    public void init() {
        if (secretKey == null || secretKey.isBlank()) {
            return;
        }
        byte[] keyBytes = Decoders.BASE64.decode(secretKey);
        this.signInKey = Keys.hmacShaKeyFor(keyBytes);
        this.jwtParser = Jwts.parser()
                .verifyWith(this.signInKey)
                .clockSkewSeconds(CLOCK_SKEW_SECONDS)
                .build();
    }

    public long getAccessTokenExpiration() {
        return accessTokenExpiration;
    }

    public long getRefreshTokenExpiration() {
        return refreshTokenExpiration;
    }

    public String generateToken(String id, String username) {
        return generateToken(id, username, "ROLE_USER", accessTokenExpiration);
    }

    public String generateToken(String id, String username, long ttlMillis) {
        return generateToken(id, username, "ROLE_USER", ttlMillis);
    }

    public String generateToken(String id, String username, String role) {
        return generateToken(id, username, role, accessTokenExpiration);
    }

    public String generateToken(String id, String username, String role, long ttlMillis) {
        return Jwts.builder()
                .subject(id)
                .claim("username", username)
                .claim("role", role != null ? role : "ROLE_USER")
                .issuedAt(new Date(System.currentTimeMillis()))
                .expiration(new Date(System.currentTimeMillis() + ttlMillis))
                .signWith(this.signInKey)
                .compact();
    }

    /**
     * Parse và verify chữ ký token duy nhất 1 lần, trả về toàn bộ Claims
     */
    public Claims extractAllClaims(String token) {
        return this.jwtParser
                .parseSignedClaims(token)
                .getPayload();
    }

    public void validateToken(String token) {
        extractAllClaims(token);
    }

    public String extractUserId(String token) {
        return extractAllClaims(token).getSubject();
    }

    public String extractRole(String token) {
        Object role = extractAllClaims(token).get("role");
        return role != null ? role.toString() : "ROLE_USER";
    }
}
