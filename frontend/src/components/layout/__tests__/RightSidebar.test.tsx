import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RightSidebar } from '../RightSidebar';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { useChatStore } from '@/features/chat/stores/useChatStore';
import { friendApi } from '@/features/friendship/api/friendApi';
import { FriendshipStatus, Gender } from '@/types';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/features/friendship/api/friendApi', () => ({
  friendApi: {
    getPendingRequests: vi.fn(),
    getSuggestions: vi.fn(),
    getFriends: vi.fn(),
    acceptRequest: vi.fn().mockResolvedValue({}),
    rejectRequest: vi.fn().mockResolvedValue({}),
    sendRequest: vi.fn().mockResolvedValue({}),
    getMutualFriends: vi.fn().mockResolvedValue([]),
  },
}));

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

const makeFriend = (id: string, name: string, username: string) => ({
  friendshipId: `fs-${id}`,
  status: FriendshipStatus.PENDING_RECEIVED,
  mutualFriendsCount: 2,
  friend: {
    id,
    username,
    fullName: name,
    displayName: name,
    avatarUrl: null,
    isVerified: false,
  },
});

describe('RightSidebar Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      currentUser: {
        userId: 'me-1',
        username: 'me',
        fullName: 'Me',
        role: 'USER',
        gender: Gender.MALE,
        isVerified: false,
        isActive: true,
      },
    });
    useChatStore.setState({ isOpen: false, activeTarget: null });

    vi.mocked(friendApi.getPendingRequests).mockResolvedValue({
      content: [
        makeFriend('u1', 'Nguyễn Văn An', 'an'),
        makeFriend('u2', 'Trần Thị Bình', 'binh'),
        makeFriend('u3', 'Lê Văn Cường', 'cuong'),
        makeFriend('u4', 'Phạm Thị Dung', 'dung'),
      ],
      page: 0,
      size: 5,
      totalElements: 4,
      totalPages: 1,
      last: true,
    });
    vi.mocked(friendApi.getSuggestions).mockResolvedValue([
      makeFriend('s1', 'Hoàng Minh', 'minh'),
      makeFriend('s2', 'Võ Lan', 'lan'),
    ]);
    vi.mocked(friendApi.getFriends).mockResolvedValue({
      content: [makeFriend('f1', 'Bạn Thân', 'banthan')],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      last: true,
    });
  });

  it('không render gì khi chưa đăng nhập', () => {
    useAuthStore.setState({ isAuthenticated: false, currentUser: null });
    const { container } = render(
      <QueryClientProvider client={createQueryClient()}>
        <RightSidebar />
      </QueryClientProvider>
    );
    expect(container.firstChild).toBeNull();
  });

  it('hiển thị tiêu đề Lời mời kết bạn (4) và chỉ render duy nhất 1 lời mời để chấp nhận/từ chối', async () => {
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RightSidebar />
      </QueryClientProvider>
    );

    expect(await screen.findByText('Lời mời kết bạn (4)')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.queryByText('Trần Thị Bình')).not.toBeInTheDocument();
    expect(screen.queryByText('Lê Văn Cường')).not.toBeInTheDocument();
    expect(screen.queryByText('Phạm Thị Dung')).not.toBeInTheDocument();

    expect(screen.getAllByRole('button', { name: /Xác nhận/i })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Xóa/i })).toHaveLength(1);
  });

  it('gọi acceptRequest và rejectRequest cho lời mời đầu tiên và điều hướng khi bấm Xem tất cả', async () => {
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RightSidebar />
      </QueryClientProvider>
    );

    const acceptBtn = await screen.findByRole('button', { name: /Xác nhận/i });
    fireEvent.click(acceptBtn);
    await waitFor(() => expect(friendApi.acceptRequest).toHaveBeenCalledWith('u1'));

    const rejectBtn = screen.getByRole('button', { name: /Xóa/i });
    fireEvent.click(rejectBtn);
    await waitFor(() => expect(friendApi.rejectRequest).toHaveBeenCalledWith('u1'));

    fireEvent.click(screen.getByRole('button', { name: /Xem tất cả/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/friends');
  });

  it('gửi lời mời kết bạn ở mục Gợi ý và mở chat nhanh ở mục Người liên hệ', async () => {
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RightSidebar />
      </QueryClientProvider>
    );

    expect(await screen.findByText('Hoàng Minh')).toBeInTheDocument();
    const addButtons = screen.getAllByRole('button', { name: /Kết bạn/i });
    fireEvent.click(addButtons[0]);
    await waitFor(() => expect(friendApi.sendRequest).toHaveBeenCalledWith('s1'));

    const chatBtn = screen.getByTitle('Nhắn tin cho Bạn Thân');
    fireEvent.click(chatBtn);
    expect(useChatStore.getState().isOpen).toBe(true);
    expect(useChatStore.getState().activeTarget?.userId).toBe('f1');
  });
});
