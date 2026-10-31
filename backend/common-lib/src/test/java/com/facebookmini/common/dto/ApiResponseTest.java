package com.facebookmini.common.dto;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class ApiResponseTest {

    @Test
    @DisplayName("created factory methods return code 201 and message Created")
    void testCreated() {
        ApiResponse<String> res1 = ApiResponse.created("sample-data");
        assertEquals(201, res1.getCode());
        assertEquals("Created", res1.getMessage());
        assertEquals("sample-data", res1.getData());

        ApiResponse<String> res2 = ApiResponse.created("Custom Created Message", "sample-data");
        assertEquals(201, res2.getCode());
        assertEquals("Custom Created Message", res2.getMessage());
        assertEquals("sample-data", res2.getData());
    }

    @Test
    @DisplayName("success factory methods return code 200 and message Success")
    void testSuccess() {
        ApiResponse<Void> empty = ApiResponse.success();
        assertEquals(200, empty.getCode());
        assertEquals("Success", empty.getMessage());
        assertNull(empty.getData());

        ApiResponse<String> withData = ApiResponse.success("ok");
        assertEquals(200, withData.getCode());
        assertEquals("Success", withData.getMessage());
        assertEquals("ok", withData.getData());
    }
}
