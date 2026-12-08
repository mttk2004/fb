package com.orbi.user.dto;

public record AdminStatsResponse(
        long totalUsers,
        long totalPosts,
        long totalVipOrders,
        long totalRevenue
) {
}
