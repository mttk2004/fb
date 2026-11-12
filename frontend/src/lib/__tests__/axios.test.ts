import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { apiClient } from '../axios';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';

vi.mock('axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('axios')>();
  return {
    ...actual,
    default: {
      ...actual.default,
      post: vi.fn(),
    },
  };
});

describe('Axios Interceptors', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      accessToken: null,
      refreshToken: null,
      currentUser: null,
      isAuthenticated: false,
    });
  });

  describe('Request Interceptor', () => {
    it('tự động gắn Bearer Token vào header nếu store có accessToken', async () => {
      useAuthStore.setState({ accessToken: 'my-jwt-token' });

      // Lấy request interceptor đã đăng ký trên apiClient
      const requestHandler = (apiClient.interceptors.request as any).handlers[0].fulfilled;
      const config = { headers: {} } as InternalAxiosRequestConfig;

      const result = await requestHandler(config);
      expect(result.headers.Authorization).toBe('Bearer my-jwt-token');
    });

    it('không chèn token nếu store không có accessToken', async () => {
      useAuthStore.setState({ accessToken: null });

      const requestHandler = (apiClient.interceptors.request as any).handlers[0].fulfilled;
      const config = { headers: {} } as InternalAxiosRequestConfig;

      const result = await requestHandler(config);
      expect(result.headers.Authorization).toBeUndefined();
    });
  });

  describe('Response Interceptor (RTR & Concurrency)', () => {
    const getResponseErrorHandler = () => (apiClient.interceptors.response as any).handlers[0].rejected;

    it('không refresh token và reject ngay nếu gặp 401 trên auth endpoints (/login, /register...)', async () => {
      const responseErrorHandler = getResponseErrorHandler();

      const error = {
        config: { url: '/api/v1/auth/login', headers: {} },
        response: { status: 401, data: { message: 'Invalid credentials' } },
      } as unknown as AxiosError;

      await expect(responseErrorHandler(error)).rejects.toEqual(error);
      // Không gọi API refresh
      expect(axios.post).not.toHaveBeenCalled();
    });

    it('xóa session và logout ngay nếu thiếu refreshToken khi gặp 401, không gây deadlock', async () => {
      const responseErrorHandler = getResponseErrorHandler();
      const logoutSpy = vi.spyOn(useAuthStore.getState(), 'logout');

      const error = {
        config: { url: '/api/v1/posts', headers: {} },
        response: { status: 401, data: { message: 'Unauthorized' } },
      } as unknown as AxiosError;

      // Không có refreshToken trong store
      useAuthStore.setState({ refreshToken: null });

      await expect(responseErrorHandler(error)).rejects.toEqual(error);
      expect(logoutSpy).toHaveBeenCalled();
    });

    it('xóa session và điều hướng login khi tài khoản bị admin khóa (code 1104 hoặc thông báo bị khóa)', async () => {
      const responseErrorHandler = getResponseErrorHandler();
      const logoutSpy = vi.spyOn(useAuthStore.getState(), 'logout');

      // Giả lập window.location để không bị JSDOM chặn điều hướng
      const originalLocation = window.location;
      delete (window as any).location;
      window.location = { ...originalLocation, href: '', pathname: '/feed' } as any;

      const error = {
        config: { url: '/api/v1/users/me', headers: {} },
        response: {
          status: 403,
          data: { code: 1104, message: 'Tài khoản của bạn đã bị khóa' },
        },
      } as unknown as AxiosError;

      await expect(responseErrorHandler(error)).rejects.toEqual(error);
      expect(logoutSpy).toHaveBeenCalled();
      expect(window.location.href).toBe('/login?locked=true');

      // Khôi phục
      (window as any).location = originalLocation;
    });
  });
});
