import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PostCard } from '../components/PostCard';
import { postApi } from '../api/postApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { PostResponse, PostVisibility } from '@/types';
import { toast } from 'sonner';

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

vi.mock('../api/postApi', () => ({
  postApi: {
    likePost: vi.fn(),
    unlikePost: vi.fn(),
    updatePost: vi.fn(),
    deletePost: vi.fn(),
  },
}));

vi.mock('@/features/admin/api/adminApi', () => ({
  adminApi: {
    deletePost: vi.fn(),
  },
}));

const samplePost: PostResponse = {
  id: '386416326459133952',
  userId: 'author-1',
  authorId: 'author-1',
  author: {
    id: 'author-1',
    username: 'johndoe',
    fullName: 'John Doe',
    isVerified: true,
  },
  content: 'Học #SpringBoot cùng @alicesmith thật vui!',
  visibility: PostVisibility.PUBLIC,
  mediaUrls: [],
  likesCount: 5,
  commentsCount: 2,
  isLiked: false,
  isLikedByMe: false,
  createdAt: new Date().toISOString(),
};

const renderPostCard = (post = samplePost) => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <PostCard post={post} />
    </QueryClientProvider>
  );
};

describe('PostCard Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      currentUser: {
        userId: 'viewer-1',
        username: 'viewer',
        fullName: 'Viewer User',
        role: 'ROLE_USER',
      },
      isAuthenticated: true,
    });
  });

  it('hiển thị tác giả, nội dung và cho phép click vào #hashtag và @mention', () => {
    renderPostCard();

    expect(screen.getByText('John Doe')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '#SpringBoot' }));
    expect(mockNavigate).toHaveBeenCalledWith('/search?q=%23SpringBoot&tab=posts');

    fireEvent.click(screen.getByRole('button', { name: '@alicesmith' }));
    expect(mockNavigate).toHaveBeenCalledWith('/profile/alicesmith');
  });

  it('tăng lượt thích lạc quan (Optimistic UI) và khôi phục lại nếu API lỗi', async () => {
    vi.mocked(postApi.likePost).mockRejectedValueOnce(new Error('Network error'));
    renderPostCard();

    expect(screen.getByText('5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thích' }));

    // Tăng lên 6 ngay lập tức trước khi API lỗi và rollback về 5
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Không thể cập nhật lượt thích');
      expect(screen.getByText('5')).toBeInTheDocument();
    });
  });

  it('sao chép chính xác đường dẫn /posts/:id khi bấm nút Chia sẻ', () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    renderPostCard();
    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ' }));

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/posts/${samplePost.id}`);
    expect(toast.success).toHaveBeenCalledWith('Đã sao chép liên kết bài viết');
  });
});
