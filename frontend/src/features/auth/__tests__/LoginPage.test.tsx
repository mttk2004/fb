import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginPage } from '../pages/LoginPage';
import { authApi } from '../api/authApi';
import { useAuthStore } from '../stores/useAuthStore';

vi.mock('@react-oauth/google', () => ({
  GoogleLogin: () => <div data-testid="google-login-btn">Google Login</div>,
}));

vi.mock('../api/authApi', () => ({
  authApi: {
    login: vi.fn(),
    googleLogin: vi.fn(),
  },
}));

const renderLoginPage = (initialEntry = '/login') => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LoginPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe('LoginPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      accessToken: null,
      refreshToken: null,
      currentUser: null,
      isAuthenticated: false,
    });
  });

  it('hiển thị cảnh báo tài khoản bị khóa khi URL có ?locked=true', () => {
    renderLoginPage('/login?locked=true');
    expect(screen.getByText(/Tài khoản đã bị tạm khóa/i)).toBeInTheDocument();
  });

  it('vô hiệu hóa nút Đăng nhập khi form chưa điền đủ thông tin', () => {
    renderLoginPage();
    const submitBtn = screen.getByRole('button', { name: 'Đăng nhập' });
    expect(submitBtn).toBeDisabled();
  });

  it('gọi authApi.login khi người dùng nhập đủ tài khoản và mật khẩu', async () => {
    vi.mocked(authApi.login).mockResolvedValueOnce({
      tokens: { accessToken: 'acc-1', refreshToken: 'ref-1' },
      profile: {
        userId: 'u-1',
        username: 'kiettest',
        fullName: 'Kiệt Test',
        role: 'ROLE_USER',
      },
    } as any);

    renderLoginPage();

    fireEvent.change(screen.getByPlaceholderText(/username hoặc name@example\.com/i), {
      target: { value: 'kiettest' },
    });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), {
      target: { value: 'Password123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    await waitFor(() => {
      expect(authApi.login).toHaveBeenCalledWith({
        username: 'kiettest',
        password: 'Password123!',
      });
    });
  });
});
