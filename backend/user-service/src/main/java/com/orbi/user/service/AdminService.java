package com.orbi.user.service;

import com.orbi.common.dto.PagedResponse;
import com.orbi.user.dto.AdminPaymentOrderResponse;
import com.orbi.user.dto.AdminStatsResponse;
import com.orbi.user.dto.SendWarningRequest;
import com.orbi.user.dto.UserProfileResponse;

public interface AdminService {

    AdminStatsResponse getStats();

    PagedResponse<UserProfileResponse> getUsers(int page, int size);

    void updateUserStatus(String userId, boolean active);

    PagedResponse<AdminPaymentOrderResponse> getPayments(int page, int size);

    void warnUser(String userId, SendWarningRequest request);
}
