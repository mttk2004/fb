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

export const authApi = {
  login: async (payload: LoginPayload): Promise<{ tokens: AuthTokens; profile: UserProfile }> => {
    const response = await apiClient.post('/api/v1/auth/login', {
      username: payload.username.trim(),
      password: payload.password,
    });
    const tokens: AuthTokens = response.data?.data || response.data;

    // Lấy thông tin hồ sơ của tài khoản hiện tại qua GET /api/v1/users/me
    const profileResponse = await apiClient.get('/api/v1/users/me', {
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
    });
    const profile: UserProfile = profileResponse.data?.data || profileResponse.data;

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
      message: response.data?.message || 'Mã OTP mới đã được gửi.',
    };
  },

  getMe: async (): Promise<UserProfile> => {
    const response = await apiClient.get('/api/v1/users/me');
    return response.data?.data || response.data;
  },

  logout: async (): Promise<void> => {
    try {
      await apiClient.post('/api/v1/auth/logout');
    } catch {
      // Bỏ qua lỗi nếu token đã hết hạn khi đăng xuất
    }
  },
};
