import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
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

  it('sử dụng width cố định sm:w-[368px] (không dùng class không hợp lệ sm:w-92) và bọc chữ dài bằng overflow-wrap:anywhere', async () => {
    const longUnbroken = 'https://example.com/' + 'a'.repeat(120);
    vi.mocked(chatApi.getMessages).mockResolvedValueOnce([
      {
        id: 'm-2',
        conversationId: 'me-1_target-1',
        senderId: 'me-1',
        recipientId: 'target-1',
        content: longUnbroken,
        isRead: true,
        createdAt: '2026-04-01T10:05:00Z',
      },
      {
        id: 'm-1',
        conversationId: 'me-1_target-1',
        senderId: 'target-1',
        recipientId: 'me-1',
        content: 'Tin ngắn',
        isRead: true,
        createdAt: '2026-04-01T10:00:00Z',
      },
    ]);

    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <ChatFloatingBox />
      </QueryClientProvider>
    );

    const box = await screen.findByTestId('chat-floating-box');
    expect(box.className).toContain('sm:w-[368px]');
    expect(box.className).toContain('sm:min-w-[368px]');
    expect(box.className).toContain('sm:max-w-[368px]');
    expect(box.className).not.toContain('sm:w-92');

    const longBubble = await screen.findByText(longUnbroken);
    const shortBubble = screen.getByText('Tin ngắn');
    expect(longBubble.className).toContain('[overflow-wrap:anywhere]');

    // Kiểm tra thứ tự sắp xếp từ cũ đến mới
    expect(shortBubble.compareDocumentPosition(longBubble) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('cho phép thu nhỏ và mở rộng lại khung chat', async () => {
    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <ChatFloatingBox />
      </QueryClientProvider>
    );

    expect(await screen.findByPlaceholderText('Nhập tin nhắn...')).toBeInTheDocument();

    const minimizeBtn = screen.getByTitle('Thu nhỏ');
    fireEvent.click(minimizeBtn);
    expect(screen.queryByPlaceholderText('Nhập tin nhắn...')).not.toBeInTheDocument();

    fireEvent.click(minimizeBtn);
    expect(screen.getByPlaceholderText('Nhập tin nhắn...')).toBeInTheDocument();
  });

  it('mở ConfirmModal và gọi deleteConversation khi xác nhận xóa cuộc trò chuyện', async () => {
    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <ChatFloatingBox />
      </QueryClientProvider>
    );

    await screen.findByText('Target User');
    fireEvent.click(screen.getByTitle('Xóa cuộc trò chuyện'));

    expect(await screen.findByText('Xóa cuộc trò chuyện?')).toBeInTheDocument();
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xóa cuộc trò chuyện' }));

    await waitFor(() => {
      expect(chatApi.deleteConversation).toHaveBeenCalledWith('target-1');
    });
  });
});
