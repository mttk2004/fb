import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NotificationPopover } from '../components/NotificationPopover';
import { notificationApi } from '../api/notificationApi';
import { NotificationType } from '@/types';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../api/notificationApi', () => ({
  notificationApi: {
    getNotifications: vi.fn(),
    markAsRead: vi.fn().mockResolvedValue({}),
    markAllAsRead: vi.fn().mockResolvedValue({}),
    deleteNotification: vi.fn().mockResolvedValue({}),
    clearAllNotifications: vi.fn().mockResolvedValue({}),
  },
}));

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

describe('NotificationPopover Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('không render khi popover đang đóng', () => {
    const { container } = render(
      <QueryClientProvider client={createQueryClient()}>
        <NotificationPopover isOpen={false} onClose={vi.fn()} />
      </QueryClientProvider>
    );
    expect(container.firstChild).toBeNull();
  });

  it('hiển thị trạng thái rỗng khi chưa có thông báo', async () => {
    vi.mocked(notificationApi.getNotifications).mockResolvedValueOnce([]);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <NotificationPopover isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    expect(await screen.findByText('Bạn chưa có thông báo mới')).toBeInTheDocument();
  });

  it('đánh dấu tất cả đã đọc và điều hướng tới bài viết khi bấm thông báo POST_LIKE', async () => {
    const onClose = vi.fn();
    vi.mocked(notificationApi.getNotifications).mockResolvedValue([
      {
        id: 'n-1',
        recipientId: 'me-1',
        type: NotificationType.POST_LIKE,
        content: 'đã thích bài viết của bạn',
        targetId: 'post-99',
        isRead: false,
        createdAt: new Date().toISOString(),
        actor: {
          id: 'u-2',
          username: 'minh',
          fullName: 'Minh Nguyễn',
          isVerified: true,
        },
      },
    ]);

    render(
      <QueryClientProvider client={createQueryClient()}>
        <NotificationPopover isOpen={true} onClose={onClose} />
      </QueryClientProvider>
    );

    const item = await screen.findByText(/đã thích bài viết của bạn/i);
    fireEvent.click(screen.getByTitle('Đánh dấu tất cả là đã đọc'));
    await waitFor(() => expect(notificationApi.markAllAsRead).toHaveBeenCalled());

    fireEvent.click(item);
    await waitFor(() => expect(notificationApi.markAsRead).toHaveBeenCalledWith('n-1'));
    expect(onClose).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/posts/post-99');
  });

  it('mở hộp thoại chi tiết cảnh báo thay vì điều hướng khi bấm SYSTEM_WARNING', async () => {
    const onClose = vi.fn();
    vi.mocked(notificationApi.getNotifications).mockResolvedValue([
      {
        id: 'n-warn',
        recipientId: 'me-1',
        type: NotificationType.SYSTEM_WARNING,
        content: 'Cảnh báo vi phạm tiêu chuẩn cộng đồng',
        isRead: false,
        createdAt: new Date().toISOString(),
        actor: {
          id: 'admin-system',
          username: 'system',
          fullName: 'Hệ thống quản trị',
        },
      },
    ]);

    render(
      <QueryClientProvider client={createQueryClient()}>
        <NotificationPopover isOpen={true} onClose={onClose} />
      </QueryClientProvider>
    );

    const warnItem = await screen.findByText(/Cảnh báo vi phạm tiêu chuẩn cộng đồng/i);
    fireEvent.click(warnItem);

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(await screen.findByText('Cảnh báo từ Quản trị viên')).toBeInTheDocument();
  });

  it('hiển thị ConfirmModal trước khi xóa toàn bộ thông báo', async () => {
    vi.mocked(notificationApi.getNotifications).mockResolvedValue([
      {
        id: 'n-1',
        recipientId: 'me-1',
        type: NotificationType.FRIEND_REQUEST,
        content: 'đã gửi lời mời kết bạn',
        isRead: true,
        createdAt: new Date().toISOString(),
        actor: { id: 'u-3', username: 'lan', fullName: 'Lan' },
      },
    ]);

    render(
      <QueryClientProvider client={createQueryClient()}>
        <NotificationPopover isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    const clearAllBtn = await screen.findByTitle('Xóa tất cả thông báo');
    fireEvent.click(clearAllBtn);

    expect(await screen.findByText('Xóa tất cả thông báo?')).toBeInTheDocument();
    const confirmBtn = screen.getByRole('button', { name: 'Xóa' });
    fireEvent.click(confirmBtn);
    await waitFor(() => expect(notificationApi.clearAllNotifications).toHaveBeenCalled());
  });
});
