import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from '@/app/App';
import { AdminNavbar } from '../components/AdminNavbar';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { authApi } from '@/features/auth/api/authApi';

vi.mock('@/features/auth/api/authApi', () => ({
  authApi: {
    getMe: vi.fn(),
    getSecurityInfo: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
  },
}));

vi.mock('@/features/post/api/postApi', () => ({
  postApi: {
    getFeed: vi.fn().mockResolvedValue({ content: [], hasMore: false }),
  },
}));

vi.mock('@/features/admin/api/adminApi', () => ({
  adminApi: {
    getStats: vi.fn().mockResolvedValue({
      totalUsers: 12,
      activeUsers: 11,
      lockedUsers: 1,
      verifiedUsers: 3,
      totalPosts: 40,
      newUsersToday: 2,
    }),
    getUsers: vi.fn().mockResolvedValue({ content: [], totalElements: 0, totalPages: 0 }),
  },
}));

vi.mock('@/lib/stompClient', () => ({
  createNotificationSocket: vi.fn(() => ({ deactivate: vi.fn() })),
}));

vi.mock('@react-oauth/google', () => ({
  GoogleLogin: () => <div data-testid="google-login-mock" />,
}));

vi.mock('sonner', () => ({
  Toaster: () => null,
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe('Admin Routing & AdminNavbar & Guest Auth Guard', () => {
  const renderWithRouter = (ui: React.ReactNode, initialEntries: string[]) => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </QueryClientProvider>
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authApi.getMe).mockResolvedValue({
      userId: 'admin-1',
      username: 'admin',
      fullName: 'Orbi Admin',
      role: 'ROLE_ADMIN',
      isActive: true,
    } as never);
    vi.mocked(authApi.getSecurityInfo).mockResolvedValue({
      authProvider: 'LOCAL',
      hasPassword: true,
      email: 'admin@orbi.vn',
    } as never);
  });

  it('Admin bấm vào /change-password được giữ lại tại trang Đổi mật khẩu (không bị redirect về /admin)', async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: 'admin-token',
      currentUser: {
        userId: 'admin-1',
        username: 'admin',
        fullName: 'Orbi Admin',
        role: 'ROLE_ADMIN',
      },
    });

    const { container } = renderWithRouter(<App />, ['/change-password']);

    expect(await screen.findByText('Đổi mật khẩu Quản trị viên')).toBeInTheDocument();
    expect(screen.getByText('Orbi Admin')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Danh sách chặn' })).not.toBeInTheDocument();

    // GatewayStatusBanner phải nằm ở cuối trang (thẻ footer)
    const footer = container.querySelector('footer');
    expect(footer).toBeInTheDocument();
    expect(footer?.textContent).toContain('Hạ tầng Gateway');
  });

  it('AdminNavbar hiển thị Orbi Admin, hỗ trợ chuyển sang /change-password và đăng xuất', async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      refreshToken: 'ref-admin',
      currentUser: {
        userId: 'admin-1',
        username: 'admin',
        fullName: 'Orbi Admin',
        role: 'ROLE_ADMIN',
      },
    });

    renderWithRouter(
      <Routes>
        <Route path="/admin" element={<AdminNavbar />} />
        <Route path="/change-password" element={<div>Admin Change Password Screen</div>} />
        <Route path="/login" element={<div>Login Screen</div>} />
      </Routes>,
      ['/admin']
    );

    expect(screen.getByText('Orbi Admin')).toBeInTheDocument();
    expect(screen.getByText('ROLE_ADMIN')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    expect(await screen.findByText('Admin Change Password Screen')).toBeInTheDocument();
  });

  it('AdminNavbar đăng xuất gọi authApi.logout và đưa về /login', async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      refreshToken: 'ref-admin',
      currentUser: {
        userId: 'admin-1',
        username: 'admin',
        fullName: 'Orbi Admin',
        role: 'ROLE_ADMIN',
      },
    });

    renderWithRouter(
      <Routes>
        <Route path="/admin" element={<AdminNavbar />} />
        <Route path="/login" element={<div>Login Screen</div>} />
      </Routes>,
      ['/admin']
    );

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() => {
      expect(authApi.logout).toHaveBeenCalledWith('ref-admin');
    });
    expect(await screen.findByText('Login Screen')).toBeInTheDocument();
  });

  it('Người dùng chưa đăng nhập tại trang chủ (/) chỉ thấy 2 tab Đăng nhập và Đăng ký', async () => {
    useAuthStore.setState({
      isAuthenticated: false,
      currentUser: null,
      accessToken: null,
    });

    renderWithRouter(<App />, ['/']);

    const tabs = await screen.findAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).toHaveTextContent('Đăng nhập');
    expect(tabs[1]).toHaveTextContent('Đăng ký');
    expect(screen.queryByRole('tab', { name: /Xác thực|Quên mật khẩu/i })).not.toBeInTheDocument();
  });
});
