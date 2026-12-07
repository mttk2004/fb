import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FriendshipActionButton } from '../components/FriendshipActionButton';
import { BlockedUsersPage } from '../pages/BlockedUsersPage';
import { friendApi } from '../api/friendApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { FriendshipStatus } from '@/types';

vi.mock('../api/friendApi', () => ({
  friendApi: {
    getStatus: vi.fn(),
    sendRequest: vi.fn(),
    acceptRequest: vi.fn(),
    rejectRequest: vi.fn(),
    cancelRequest: vi.fn(),
    unfriend: vi.fn(),
    blockUser: vi.fn(),
    unblockUser: vi.fn(),
    getBlockedUsers: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const renderWithProviders = (ui: React.ReactNode) => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
};

describe('FriendshipActionButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      currentUser: { userId: 'me-1', username: 'me', fullName: 'Me User', role: 'ROLE_USER' },
    });
  });

  it('hiển thị nút bị vô hiệu hóa khi tài khoản đích đã bị khóa', () => {
    renderWithProviders(
      <FriendshipActionButton targetUserId="u-locked" targetUserName="Locked User" isTargetActive={false} />
    );

    const btn = screen.getByRole('button', { name: /Tài khoản bị khóa/i });
    expect(btn).toBeDisabled();
  });

  it('hiển thị nút Thêm bạn bè cho trạng thái NONE và gọi sendRequest', async () => {
    vi.mocked(friendApi.getStatus).mockResolvedValueOnce(FriendshipStatus.NONE);
    vi.mocked(friendApi.sendRequest).mockResolvedValueOnce(undefined as never);

    renderWithProviders(<FriendshipActionButton targetUserId="u-2" targetUserName="Minh" />);

    const addBtn = await screen.findByRole('button', { name: /Thêm bạn bè/i });
    fireEvent.click(addBtn);

    await waitFor(() => {
      expect(friendApi.sendRequest).toHaveBeenCalledWith('u-2');
    });
  });

  it('cho phép Chấp nhận hoặc Từ chối khi trạng thái là PENDING_RECEIVED', async () => {
    vi.mocked(friendApi.getStatus).mockResolvedValueOnce(FriendshipStatus.PENDING_RECEIVED);
    vi.mocked(friendApi.acceptRequest).mockResolvedValueOnce(undefined as never);

    renderWithProviders(<FriendshipActionButton targetUserId="u-3" targetUserName="Lan" />);

    const acceptBtn = await screen.findByRole('button', { name: /Chấp nhận/i });
    expect(screen.getByRole('button', { name: /Từ chối/i })).toBeInTheDocument();

    fireEvent.click(acceptBtn);
    await waitFor(() => {
      expect(friendApi.acceptRequest).toHaveBeenCalledWith('u-3');
    });
  });

  it('cho phép Hủy lời mời khi trạng thái là PENDING_SENT', async () => {
    vi.mocked(friendApi.getStatus).mockResolvedValueOnce(FriendshipStatus.PENDING_SENT);
    vi.mocked(friendApi.cancelRequest).mockResolvedValueOnce(undefined as never);

    renderWithProviders(<FriendshipActionButton targetUserId="u-4" targetUserName="Huy" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đã gửi lời mời/i }));
    fireEvent.click(screen.getByRole('button', { name: /Hủy lời mời/i }));

    await waitFor(() => {
      expect(friendApi.cancelRequest).toHaveBeenCalledWith('u-4');
    });
  });

  it('mở menu Bạn bè và xác nhận Hủy kết bạn qua modal', async () => {
    vi.mocked(friendApi.getStatus).mockResolvedValueOnce(FriendshipStatus.FRIENDS);
    vi.mocked(friendApi.unfriend).mockResolvedValueOnce(undefined as never);

    renderWithProviders(<FriendshipActionButton targetUserId="u-5" targetUserName="An" />);

    fireEvent.click(await screen.findByRole('button', { name: /Bạn bè/i }));
    fireEvent.click(screen.getByRole('button', { name: /Hủy kết bạn/i }));

    expect(screen.getByText('Hủy kết bạn với An?')).toBeInTheDocument();
    const confirmButtons = screen.getAllByRole('button', { name: 'Hủy kết bạn' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(friendApi.unfriend).toHaveBeenCalledWith('u-5');
    });
  });

  it('hiển thị nút Bỏ chặn khi BLOCKED_BY_ME và ẩn hoàn toàn khi BLOCKED_BY_TARGET', async () => {
    vi.mocked(friendApi.getStatus).mockResolvedValueOnce(FriendshipStatus.BLOCKED_BY_ME);
    vi.mocked(friendApi.unblockUser).mockResolvedValueOnce(undefined as never);

    const { unmount } = renderWithProviders(
      <FriendshipActionButton targetUserId="u-6" targetUserName="Spammer" />
    );

    const unblockBtn = await screen.findByRole('button', { name: /Bỏ chặn/i });
    fireEvent.click(unblockBtn);
    await waitFor(() => {
      expect(friendApi.unblockUser).toHaveBeenCalledWith('u-6');
    });
    unmount();

    vi.mocked(friendApi.getStatus).mockResolvedValueOnce(FriendshipStatus.BLOCKED_BY_TARGET);
    const { container } = renderWithProviders(
      <FriendshipActionButton targetUserId="u-7" targetUserName="BlockedBy" />
    );
    await waitFor(() => {
      expect(container.firstChild).toBeNull();
    });
  });
});

describe('BlockedUsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hiển thị trạng thái trống khi chưa chặn ai', async () => {
    vi.mocked(friendApi.getBlockedUsers).mockResolvedValueOnce({ content: [] } as never);

    renderWithProviders(<BlockedUsersPage />);

    expect(await screen.findByText('Bạn chưa chặn người dùng nào')).toBeInTheDocument();
  });

  it('lọc danh sách chặn theo từ khóa và gọi unblockUser khi bấm Bỏ chặn', async () => {
    vi.mocked(friendApi.getBlockedUsers).mockResolvedValueOnce({
      content: [
        {
          friend: { id: 'b-1', username: 'spam_01', displayName: 'Tài Khoản Spam', isVerified: false },
        },
        {
          friend: { id: 'b-2', username: 'troll_02', displayName: 'Người Gây Rối', isVerified: false },
        },
      ],
    } as never);
    vi.mocked(friendApi.unblockUser).mockResolvedValueOnce(undefined as never);

    renderWithProviders(<BlockedUsersPage />);

    expect(await screen.findByText('Tài Khoản Spam')).toBeInTheDocument();
    expect(screen.getByText('Người Gây Rối')).toBeInTheDocument();

    // Lọc danh sách
    fireEvent.change(screen.getByPlaceholderText('Tìm trong danh sách chặn...'), {
      target: { value: 'spam' },
    });
    expect(screen.getByText('Tài Khoản Spam')).toBeInTheDocument();
    expect(screen.queryByText('Người Gây Rối')).not.toBeInTheDocument();

    // Bỏ chặn
    fireEvent.click(screen.getByRole('button', { name: /Bỏ chặn/i }));
    await waitFor(() => {
      expect(friendApi.unblockUser).toHaveBeenCalledWith('b-1');
    });
  });
});
