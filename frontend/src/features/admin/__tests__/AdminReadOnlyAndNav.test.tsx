import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PostCard } from '@/features/post/components/PostCard';
import { CommentSection } from '@/features/comment/components/CommentSection';
import { FriendshipActionButton } from '@/features/friendship/components/FriendshipActionButton';
import { LeftSidebar } from '@/components/layout/LeftSidebar';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { postApi } from '@/features/post/api/postApi';
import { adminApi } from '@/features/admin/api/adminApi';
import { PostVisibility } from '@/types';

vi.mock('@/features/post/api/postApi', () => ({
  postApi: {
    likePost: vi.fn(),
    unlikePost: vi.fn(),
    getComments: vi.fn(),
    createComment: vi.fn(),
    likeComment: vi.fn(),
    deleteComment: vi.fn(),
    getCommentReplies: vi.fn().mockResolvedValue([]),
    getTrendingHashtags: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/features/admin/api/adminApi', () => ({
  adminApi: {
    deletePost: vi.fn().mockResolvedValue(undefined),
    deleteComment: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@/features/friendship/api/friendApi', () => ({
  friendApi: {
    getStatus: vi.fn(),
    getPendingCount: vi.fn().mockResolvedValue(0),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const renderWithProviders = (ui: React.ReactNode, initialEntries = ['/']) => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
};

describe('Admin Read-Only Enforcement & LeftSidebar Footer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      currentUser: {
        userId: 'admin-system-id',
        username: 'admin',
        fullName: 'Quản Trị Viên Hệ Thống',
        role: 'ROLE_ADMIN',
      },
    });
  });

  it('Admin xem PostCard ở chế độ chỉ đọc: ẩn nút Thích và đổi nút bình luận thành Xem bình luận', () => {
    renderWithProviders(
      <PostCard
        post={{
          id: 'p-1',
          authorId: 'u-1',
          content: 'Nội dung cộng đồng',
          visibility: PostVisibility.PUBLIC,
          mediaUrls: [],
          likesCount: 5,
          commentsCount: 2,
          isLiked: false,
          createdAt: new Date().toISOString(),
          author: { id: 'u-1', username: 'kiettest', fullName: 'Nguyễn Tuấn Kiệt' },
        }}
      />
    );

    expect(screen.queryByRole('button', { name: 'Thích' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xem bình luận' })).toBeInTheDocument();
    expect(postApi.likePost).not.toHaveBeenCalled();
  });

  it('Admin xem CommentSection: ẩn ô nhập bình luận, ẩn nút Thích/Phản hồi, và xóa vi phạm qua adminApi', async () => {
    vi.mocked(postApi.getComments).mockResolvedValueOnce([
      {
        id: 'c-1',
        postId: 'p-1',
        authorId: 'u-1',
        content: 'Bình luận kiểm duyệt',
        likesCount: 0,
        isLiked: false,
        createdAt: new Date().toISOString(),
        author: { id: 'u-1', username: 'kiettest', fullName: 'Nguyễn Tuấn Kiệt' },
      } as never,
    ]);

    renderWithProviders(<CommentSection postId="p-1" />);

    expect(await screen.findByText('Bình luận kiểm duyệt')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Viết bình luận công khai...')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thích' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Phản hồi' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa bình luận' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }));

    await waitFor(() => {
      expect(adminApi.deleteComment).toHaveBeenCalledWith('p-1', 'c-1');
    });
    expect(postApi.deleteComment).not.toHaveBeenCalled();
  });

  it('FriendshipActionButton ẩn hoàn toàn đối với ROLE_ADMIN', () => {
    const { container } = renderWithProviders(
      <FriendshipActionButton targetUserId="u-1" targetUserName="Nguyễn Tuấn Kiệt" />
    );
    expect(container.firstChild).toBeNull();
  });

  it('LeftSidebar ghim cố định phần bản quyền ở đáy cột bên trái và không highlight Bảng tin tại /settings/blocking', () => {
    useAuthStore.setState({
      isAuthenticated: true,
      currentUser: {
        userId: 'u-1',
        username: 'kiettest',
        fullName: 'Nguyễn Tuấn Kiệt',
        role: 'ROLE_USER',
      },
    });

    const { container } = renderWithProviders(
      <LeftSidebar activeTab="none" setActiveTab={vi.fn()} />,
      ['/settings/blocking']
    );

    const aside = container.querySelector('aside');
    expect(aside?.className).toContain('flex-col');

    const footerBrand = screen.getByText('Orbi Network · Microservices v2');
    expect(footerBrand.parentElement?.className).toContain('mt-auto');
    expect(screen.getByText('© 2026 Mai Trần Tuấn Kiệt')).toBeInTheDocument();

    const feedBtn = screen.getByRole('button', { name: 'Bảng tin' });
    const privacyBtn = screen.getByRole('button', { name: 'Quyền riêng tư' });
    expect(feedBtn.className).not.toContain('bg-orbi-primary');
    expect(privacyBtn.className).toContain('bg-orbi-primary');
  });
});
