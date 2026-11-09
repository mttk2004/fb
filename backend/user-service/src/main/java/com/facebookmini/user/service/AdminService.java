package com.facebookmini.user.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.user.dto.AdminPaymentOrderResponse;
import com.facebookmini.user.dto.AdminStatsResponse;
import com.facebookmini.user.dto.SendWarningRequest;
import com.facebookmini.user.dto.UserProfileResponse;

public interface AdminService {

    AdminStatsResponse getStats();

    PagedResponse<UserProfileResponse> getUsers(int page, int size);

    void updateUserStatus(String userId, boolean active);

    PagedResponse<AdminPaymentOrderResponse> getPayments(int page, int size);

    void warnUser(String userId, SendWarningRequest request);
}
