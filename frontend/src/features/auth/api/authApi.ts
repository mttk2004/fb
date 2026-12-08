import { apiClient } from '@/lib/axios';
import { UserProfile } from '@/types';

export interface LoginPayload {
  username: string; // Tên đăng nhập hoặc Email
  password: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  fullName: string;
}

export interface VerifyEmailPayload {
  email: string;
  otp: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn?: number;
}

export interface AuthSecurityInfo {
  authProvider: string;
  hasPassword: boolean;
  email: string;
}

const fetchProfileWithRetry = async (
  accessToken?: string,
  maxRetries = 4,
  baseDelay = 350
): Promise<UserProfile> => {
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await apiClient.get('/api/v1/users/me', { headers });
      const profile = response.data?.data || response.data;
      if (profile) return profile;
    } catch (err: any) {
      const isNotFound = err.response?.status === 404 || err.response?.data?.code === 1201;
      if (isNotFound && attempt < maxRetries - 1) {
        await new Promise((resolve) => setTimeout(resolve, baseDelay * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw new Error('Không thể tải thông tin hồ sơ người dùng');
};

export const authApi = {
  login: async (payload: LoginPayload): Promise<{ tokens: AuthTokens; profile: UserProfile }> => {
    const response = await apiClient.post('/api/v1/auth/login', {
      username: payload.username.trim(),
      password: payload.password,
    });
    const tokens: AuthTokens = response.data?.data || response.data;

    // Lấy thông tin hồ sơ của tài khoản hiện tại qua GET /api/v1/users/me (hỗ trợ retry đợi Kafka tạo profile)
    const profile = await fetchProfileWithRetry(tokens.accessToken);

    return { tokens, profile };
  },

  loginWithGoogle: async (idToken: string): Promise<{ tokens: AuthTokens; profile: UserProfile }> => {
    const response = await apiClient.post('/api/v1/auth/google', { idToken });
    const tokens: AuthTokens = response.data?.data || response.data;

    // Lấy thông tin hồ sơ của tài khoản hiện tại qua GET /api/v1/users/me (hỗ trợ retry đợi Kafka tạo profile)
    const profile = await fetchProfileWithRetry(tokens.accessToken);

    return { tokens, profile };
  },

  register: async (payload: RegisterPayload): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/v1/auth/register', {
      username: payload.username.trim(),
      email: payload.email.trim(),
      password: payload.password,
      fullName: payload.fullName.trim(),
    });
    return {
      message: response.data?.message || 'Đăng ký thành công! Vui lòng kiểm tra mã OTP để kích hoạt tài khoản.',
    };
  },

  verifyEmail: async (payload: VerifyEmailPayload): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/v1/auth/verify-email', {
      email: payload.email.trim(),
      otp: payload.otp.trim(),
    });
    return {
      message: response.data?.data || response.data?.message || 'Kích hoạt tài khoản thành công',
    };
  },

  resendVerification: async (email: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/v1/auth/resend-verification', {
      email: email.trim(),
    });
    return {
      message: response.data?.data || response.data?.message || 'Mã OTP mới đã được gửi.',
    };
  },

  getMe: async (): Promise<UserProfile> => {
    return fetchProfileWithRetry();
  },

  getSecurityInfo: async (): Promise<AuthSecurityInfo> => {
    const response = await apiClient.get('/api/v1/auth/password/info');
    return response.data?.data || response.data;
  },

  logout: async (refreshToken?: string | null): Promise<void> => {
    try {
      const token = refreshToken || (typeof window !== 'undefined' ? localStorage.getItem('orbi_refresh_token') : null);
      if (token) {
        await apiClient.post('/api/v1/auth/logout', { refreshToken: token });
      } else {
        await apiClient.post('/api/v1/auth/logout');
      }
    } catch {
      // Graceful degradation: Ngay cả khi server lỗi mạng hoặc token hết hạn, client vẫn dọn sạch session cục bộ
    }
  },

  forgotPassword: async (email: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/v1/auth/forgot-password', {
      email: email.trim(),
    });
    return {
      message: response.data?.message || 'Mã OTP khôi phục mật khẩu đã được gửi đến email của bạn.',
    };
  },

  resetPassword: async (payload: { email: string; otp: string; newPassword: string }): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/v1/auth/reset-password', {
      email: payload.email.trim(),
      otp: payload.otp.trim(),
      newPassword: payload.newPassword,
    });
    return {
      message: response.data?.message || 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập.',
    };
  },

  changePassword: async (payload: { oldPassword: string; newPassword: string }): Promise<void> => {
    await apiClient.put('/api/v1/auth/password', {
      oldPassword: payload.oldPassword,
      newPassword: payload.newPassword,
    });
  },
};
