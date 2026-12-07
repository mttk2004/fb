package com.facebookmini.user.util;

import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class VNPayUtilsTest {

    @Test
    @DisplayName("hmacSHA512 returns deterministic 128-hex lowercase digest and empty string on null inputs")
    void hmacSHA512_validAndNulls() {
        assertThat(VNPayUtils.hmacSHA512(null, "data")).isEmpty();
        assertThat(VNPayUtils.hmacSHA512("secret", null)).isEmpty();

        String sig1 = VNPayUtils.hmacSHA512("TEST_SECRET", "vnp_Amount=5000000&vnp_TxnRef=123");
        String sig2 = VNPayUtils.hmacSHA512("TEST_SECRET", "vnp_Amount=5000000&vnp_TxnRef=123");
        assertThat(sig1).hasSize(128).matches("^[0-9a-f]{128}$");
        assertThat(sig1).isEqualTo(sig2);
        assertThat(sig1).isNotEqualTo(VNPayUtils.hmacSHA512("OTHER_SECRET", "vnp_Amount=5000000&vnp_TxnRef=123"));
    }

    @Test
    @DisplayName("hashAllFields sorts keys alphabetically, skips blank/null values, and matches hmacSHA512")
    void hashAllFields_sortsAndSkipsBlanks() {
        Map<String, String> fields = new HashMap<>();
        fields.put("vnp_TxnRef", "999");
        fields.put("vnp_Amount", "5000000");
        fields.put("vnp_Blank", "   ");
        fields.put("vnp_Null", null);

        String actual = VNPayUtils.hashAllFields(fields, "SECRET");
        String expected = VNPayUtils.hmacSHA512("SECRET", "vnp_Amount=5000000&vnp_TxnRef=999");

        assertThat(actual).isEqualTo(expected);
    }

    @Test
    @DisplayName("getIpAddress resolves X-FORWARDED-FOR (multi-hop), X-Real-IP, remoteAddr, and fallback 127.0.0.1")
    void getIpAddress_allFallbacks() {
        HttpServletRequest req1 = mock(HttpServletRequest.class);
        when(req1.getHeader("X-FORWARDED-FOR")).thenReturn("203.0.113.5, 10.0.0.1");
        assertThat(VNPayUtils.getIpAddress(req1)).isEqualTo("203.0.113.5");

        HttpServletRequest req2 = mock(HttpServletRequest.class);
        when(req2.getHeader("X-FORWARDED-FOR")).thenReturn("unknown");
        when(req2.getHeader("X-Real-IP")).thenReturn("198.51.100.7");
        assertThat(VNPayUtils.getIpAddress(req2)).isEqualTo("198.51.100.7");

        HttpServletRequest req3 = mock(HttpServletRequest.class);
        when(req3.getHeader("X-FORWARDED-FOR")).thenReturn(null);
        when(req3.getHeader("X-Real-IP")).thenReturn("");
        when(req3.getRemoteAddr()).thenReturn("192.168.1.10");
        assertThat(VNPayUtils.getIpAddress(req3)).isEqualTo("192.168.1.10");

        HttpServletRequest req4 = mock(HttpServletRequest.class);
        when(req4.getHeader("X-FORWARDED-FOR")).thenThrow(new RuntimeException("boom"));
        assertThat(VNPayUtils.getIpAddress(req4)).isEqualTo("127.0.0.1");

        HttpServletRequest req5 = mock(HttpServletRequest.class);
        assertThat(VNPayUtils.getIpAddress(req5)).isEqualTo("127.0.0.1");
    }
}
