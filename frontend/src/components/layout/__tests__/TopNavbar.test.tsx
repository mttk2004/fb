import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TopNavbar } from '../TopNavbar';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';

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
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      currentUser: {
        userId: 'u-1',
        username: 'kiettest',
        fullName: 'Tuấn Kiệt',
        role: 'ROLE_USER',
      },
      isAuthenticated: true,
    });
  });

  it('tự động focus ô tìm kiếm khi nhấn phím tắt Ctrl+K', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <TopNavbar activeTab="feed" setActiveTab={vi.fn()} onOpenAuthModal={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const searchInput = screen.getByPlaceholderText('Tìm kiếm người dùng hoặc bài viết...');
    expect(document.activeElement).not.toBe(searchInput);

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(document.activeElement).toBe(searchInput);
  });

  it('hiển thị nhãn gợi ý phím tắt Ctrl K khi ô tìm kiếm đang trống', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <TopNavbar activeTab="feed" setActiveTab={vi.fn()} onOpenAuthModal={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByText('Ctrl K')).toBeInTheDocument();
  });
});
