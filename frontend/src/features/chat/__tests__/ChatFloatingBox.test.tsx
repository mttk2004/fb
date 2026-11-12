import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ChatFloatingBox } from '../components/ChatFloatingBox';
import { useChatStore } from '../stores/useChatStore';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { chatApi } from '../api/chatApi';
import { profileApi } from '@/features/profile/api/profileApi';
import { friendApi } from '@/features/friendship/api/friendApi';
import { Gender } from '@/types';

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('../api/chatApi', () => ({
  chatApi: {
    getMessages: vi.fn().mockResolvedValue([]),
    sendMessage: vi.fn(),
    markAsRead: vi.fn().mockResolvedValue({}),
    deleteConversation: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('@/features/profile/api/profileApi', () => ({
  profileApi: {
    getUserProfile: vi.fn().mockResolvedValue({
      id: 'p-2',
      userId: 'target-1',
      username: 'targetuser',
      fullName: 'Target User',
      isActive: true,
    }),
  },
}));

vi.mock('@/features/friendship/api/friendApi', () => ({
  friendApi: {
    getStatus: vi.fn().mockResolvedValue('ACCEPTED'),
  },
}));

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

describe('ChatFloatingBox Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      currentUser: {
        userId: 'me-1',
        username: 'me',
        fullName: 'Current User',
        role: 'USER',
        gender: Gender.MALE,
        isVerified: false,
        isActive: true,
      },
    });

    useChatStore.setState({
      isOpen: true,
      activeTarget: {
        userId: 'target-1',
        fullName: 'Target User',
      },
    });
  });

  it('không render gì nếu chat không mở hoặc chưa có activeTarget', () => {
    useChatStore.setState({ isOpen: false });
    const { container } = render(
      <QueryClientProvider client={createTestQueryClient()}>
        <ChatFloatingBox />
      </QueryClientProvider>
    );
    expect(container.firstChild).toBeNull();
  });

  it('render giao diện chat đầy đủ với tên đối phương và ô nhập liệu', async () => {
    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <ChatFloatingBox />
      </QueryClientProvider>
    );

    expect(await screen.findByText('Target User')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Nhập tin nhắn...')).toBeInTheDocument();
  });

  it('hiển thị banner khóa và ẩn input khi tài khoản đối phương bị khóa (isActive === false)', async () => {
    vi.mocked(profileApi.getUserProfile).mockResolvedValueOnce({
      id: 'p-2',
      userId: 'target-1',
      username: 'targetuser',
      fullName: 'Target User',
      isActive: false, // Tài khoản bị khóa
    } as any);

    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <ChatFloatingBox />
      </QueryClientProvider>
    );

    expect(
      await screen.findByText('Tài khoản này đã bị khóa. Không thể gửi tin nhắn mới.')
    ).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Nhập tin nhắn...')).not.toBeInTheDocument();
  });

  it('xóa input tạm thời và phục hồi lại nội dung nếu gửi tin nhắn thất bại', async () => {
    const queryClient = createTestQueryClient();
    // Giả lập API gửi tin nhắn bị từ chối
    vi.mocked(chatApi.sendMessage).mockRejectedValueOnce({
      response: { data: { message: 'Bạn đã bị người dùng này chặn' } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ChatFloatingBox />
      </QueryClientProvider>
    );

    const input = await screen.findByPlaceholderText('Nhập tin nhắn...') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Xin chào bạn' } });
    expect(input.value).toBe('Xin chào bạn');

    const form = input.closest('form');
    fireEvent.submit(form!);

    // Chờ xử lý onError phục hồi lại nội dung
    await waitFor(() => {
      expect(input.value).toBe('Xin chào bạn');
    });
  });
});
