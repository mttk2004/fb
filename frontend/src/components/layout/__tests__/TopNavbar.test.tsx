import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TopNavbar } from '../TopNavbar';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { authApi } from '@/features/auth/api/authApi';

vi.mock('@/features/notification/api/notificationApi', () => ({
  notificationApi: { getUnreadCount: vi.fn().mockResolvedValue(0) },
}));
vi.mock('@/features/chat/api/chatApi', () => ({
  chatApi: { getUnreadCount: vi.fn().mockResolvedValue(0) },
}));
vi.mock('@/features/friendship/api/friendApi', () => ({
  friendApi: { getPendingCount: vi.fn().mockResolvedValue(0) },
}));
vi.mock('@/features/search/api/searchApi', () => ({
  searchApi: {
    searchUsers: vi.fn().mockResolvedValue([]),
    searchPosts: vi.fn().mockResolvedValue([]),
  },
}));
vi.mock('@/features/auth/api/authApi', () => ({
  authApi: { logout: vi.fn().mockResolvedValue(undefined) },
}));

describe('TopNavbar Component', () => {
  const renderNavbar = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <TopNavbar activeTab="feed" setActiveTab={vi.fn()} onOpenAuthModal={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      currentUser: {
        userId: 'u-1',
        username: 'kiettest',
        fullName: 'Tuấn Kiệt',
        role: 'ROLE_USER',
        isVerified: false,
      },
      isAuthenticated: true,
    });
  });

  it('tự động focus ô tìm kiếm khi nhấn phím tắt Ctrl+K', () => {
    renderNavbar();

    const searchInput = screen.getByPlaceholderText('Tìm kiếm người dùng hoặc bài viết...');
    expect(document.activeElement).not.toBe(searchInput);

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(document.activeElement).toBe(searchInput);
  });

  it('hiển thị nhãn gợi ý phím tắt Ctrl K và thương hiệu Orbi', () => {
    renderNavbar();
    expect(screen.getByText('Ctrl K')).toBeInTheDocument();
    expect(screen.getByText('Orbi')).toBeInTheDocument();
  });

  it('mở menu tài khoản khi bấm avatar và tự động đóng khi bấm ra ngoài hoặc nhấn Escape', () => {
    renderNavbar();

    const avatarTrigger = screen.getByRole('button', { name: /Kiệt/i });
    fireEvent.click(avatarTrigger);
    expect(screen.getByRole('button', { name: /Đăng xuất/i })).toBeInTheDocument();

    // Bấm bên ngoài (mousedown trên document.body) phải đóng menu
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('button', { name: /Đăng xuất/i })).not.toBeInTheDocument();

    // Mở lại và đóng bằng Escape
    fireEvent.click(avatarTrigger);
    expect(screen.getByRole('button', { name: /Đăng xuất/i })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: /Đăng xuất/i })).not.toBeInTheDocument();
  });

  it('mở modal Đăng ký Tích Xanh qua Portal ra ngoài thẻ header và hỗ trợ đăng xuất', async () => {
    const { container } = renderNavbar();

    fireEvent.click(screen.getByRole('button', { name: /Kiệt/i }));
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký Tích Xanh/i }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    const header = container.querySelector('header');
    expect(header?.contains(dialog)).toBe(false);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Thử đăng xuất
    fireEvent.click(screen.getByRole('button', { name: /Kiệt/i }));
    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/i }));

    await waitFor(() => {
      expect(authApi.logout).toHaveBeenCalledTimes(1);
    });
  });

  it('hiển thị nút Đăng nhập và Đăng ký khi chưa đăng nhập', () => {
    useAuthStore.setState({ currentUser: null, isAuthenticated: false });
    renderNavbar();

    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đăng ký' })).toBeInTheDocument();
  });
});
