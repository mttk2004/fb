import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CommentSection } from '../components/CommentSection';
import { postApi } from '@/features/post/api/postApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { formatFullDateTime } from '@/lib/utils';

vi.mock('@/features/post/api/postApi', () => ({
  postApi: {
    getComments: vi.fn(),
    createComment: vi.fn(),
    deleteComment: vi.fn(),
    updateComment: vi.fn(),
    likeComment: vi.fn(),
    unlikeComment: vi.fn(),
    getCommentReplies: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('CommentSection & CommentItem', () => {
  const sampleCreatedAt = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();

  const renderSection = () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <CommentSection postId="post-1" />
        </MemoryRouter>
      </QueryClientProvider>
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      currentUser: {
        userId: 'u-1',
        username: 'kiet',
        fullName: 'Tuấn Kiệt',
        role: 'ROLE_USER',
      },
    });
    vi.mocked(postApi.getCommentReplies).mockResolvedValue([]);
  });

  it('hiển thị trạng thái trống khi bài viết chưa có bình luận và gửi bình luận mới thành công', async () => {
    vi.mocked(postApi.getComments).mockResolvedValueOnce([]);
    vi.mocked(postApi.createComment).mockResolvedValueOnce({ id: 'c-new' } as never);

    renderSection();

    expect(await screen.findByText(/Hãy là người đầu tiên bình luận/i)).toBeInTheDocument();

    const input = screen.getByPlaceholderText('Viết bình luận công khai...');
    fireEvent.change(input, { target: { value: 'Bình luận đầu tiên trên Orbi!' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(postApi.createComment).toHaveBeenCalledWith('post-1', {
        content: 'Bình luận đầu tiên trên Orbi!',
      });
    });
  });

  it('hiển thị thời gian tương đối ("1 tháng trước") kèm tooltip thời gian chi tiết khi hover', async () => {
    vi.mocked(postApi.getComments).mockResolvedValueOnce([
      {
        id: 'c-1',
        postId: 'post-1',
        authorId: 'u-1',
        content: 'Bài viết rất hay',
        likesCount: 2,
        isLiked: false,
        createdAt: sampleCreatedAt,
        author: {
          id: 'u-1',
          username: 'kiet',
          fullName: 'Tuấn Kiệt',
          isVerified: true,
        },
      } as never,
    ]);

    renderSection();

    const relativeTimeEl = await screen.findByText('1 tháng trước');
    expect(relativeTimeEl).toBeInTheDocument();
    expect(relativeTimeEl).toHaveAttribute('title', formatFullDateTime(sampleCreatedAt));
  });

  it('hỗ trợ thích, chỉnh sửa và xóa bình luận của chính mình', async () => {
    vi.mocked(postApi.getComments).mockResolvedValue([
      {
        id: 'c-1',
        postId: 'post-1',
        authorId: 'u-1',
        content: 'Nội dung cũ',
        likesCount: 0,
        isLiked: false,
        createdAt: sampleCreatedAt,
        author: { id: 'u-1', username: 'kiet', fullName: 'Tuấn Kiệt' },
      } as never,
    ]);
    vi.mocked(postApi.likeComment).mockResolvedValueOnce(undefined as never);
    vi.mocked(postApi.updateComment).mockResolvedValueOnce({ id: 'c-1' } as never);
    vi.mocked(postApi.deleteComment).mockResolvedValueOnce(undefined as never);

    renderSection();

    expect(await screen.findByText('Nội dung cũ')).toBeInTheDocument();

    // Like
    fireEvent.click(screen.getByRole('button', { name: 'Thích' }));
    await waitFor(() => {
      expect(postApi.likeComment).toHaveBeenCalledWith('post-1', 'c-1');
    });

    // Edit
    fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa bình luận' }));
    const editInput = screen.getByDisplayValue('Nội dung cũ');
    fireEvent.change(editInput, { target: { value: 'Nội dung đã sửa' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu/i }));

    await waitFor(() => {
      expect(postApi.updateComment).toHaveBeenCalledWith('post-1', 'c-1', {
        content: 'Nội dung đã sửa',
      });
    });

    // Delete via confirm modal
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bình luận' }));
    expect(screen.getByText('Xóa bình luận?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }));

    await waitFor(() => {
      expect(postApi.deleteComment).toHaveBeenCalledWith('post-1', 'c-1');
    });
  });
});
