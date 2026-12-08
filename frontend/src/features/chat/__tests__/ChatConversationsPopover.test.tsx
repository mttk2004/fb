import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ChatConversationsPopover } from '../components/ChatConversationsPopover';
import { chatApi } from '../api/chatApi';
import { profileApi } from '@/features/profile/api/profileApi';
import { useChatStore } from '../stores/useChatStore';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../api/chatApi', () => ({
  chatApi: {
    getConversations: vi.fn(),
    deleteConversation: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('@/features/profile/api/profileApi', () => ({
  profileApi: {
    getBatchProfiles: vi.fn(),
  },
}));

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

describe('ChatConversationsPopover Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useChatStore.setState({ isOpen: false, activeTarget: null });
  });

  it('hiển thị trạng thái rỗng khi chưa có cuộc trò chuyện', async () => {
    vi.mocked(chatApi.getConversations).mockResolvedValue([]);
    vi.mocked(profileApi.getBatchProfiles).mockResolvedValue([]);

    render(
      <QueryClientProvider client={createQueryClient()}>
        <ChatConversationsPopover isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    expect(await screen.findByText('Chưa có cuộc trò chuyện nào')).toBeInTheDocument();
  });

  it('hiển thị danh sách hội thoại kèm hồ sơ batch và mở ChatFloatingBox khi click', async () => {
    const onClose = vi.fn();
    vi.mocked(chatApi.getConversations).mockResolvedValue([
      {
        conversationId: 'conv-1',
        otherUserId: 'u-2',
        lastSenderId: 'u-2',
        lastMessage: 'Chào bạn nhé!',
        lastMessageAt: new Date().toISOString(),
        unreadCount: 2,
      },
    ]);
    vi.mocked(profileApi.getBatchProfiles).mockResolvedValue([
      {
        userId: 'u-2',
        username: 'linh',
        fullName: 'Nguyễn Linh',
        avatarUrl: 'https://cdn.example.com/linh.png',
        isVerified: true,
        isActive: true,
      } as any,
    ]);

    render(
      <QueryClientProvider client={createQueryClient()}>
        <ChatConversationsPopover isOpen={true} onClose={onClose} />
      </QueryClientProvider>
    );

    expect(await screen.findByText('Nguyễn Linh')).toBeInTheDocument();
    expect(screen.getByText('Chào bạn nhé!')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Nguyễn Linh'));
    expect(useChatStore.getState().isOpen).toBe(true);
    expect(useChatStore.getState().activeTarget?.userId).toBe('u-2');
    expect(onClose).toHaveBeenCalled();
  });

  it('xác nhận xóa cuộc trò chuyện qua ConfirmModal', async () => {
    vi.mocked(chatApi.getConversations).mockResolvedValue([
      {
        conversationId: 'conv-1',
        otherUserId: 'u-2',
        lastSenderId: 'u-2',
        lastMessage: 'Hello',
        lastMessageAt: new Date().toISOString(),
        unreadCount: 0,
      },
    ]);
    vi.mocked(profileApi.getBatchProfiles).mockResolvedValue([
      {
        userId: 'u-2',
        username: 'linh',
        fullName: 'Nguyễn Linh',
      } as any,
    ]);

    render(
      <QueryClientProvider client={createQueryClient()}>
        <ChatConversationsPopover isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    const delBtn = await screen.findByTitle('Xóa cuộc trò chuyện');
    fireEvent.click(delBtn);

    const confirmBtn = await screen.findByRole('button', { name: 'Xóa' });
    fireEvent.click(confirmBtn);
    await waitFor(() => expect(chatApi.deleteConversation).toHaveBeenCalledWith('u-2'));
  });
});
