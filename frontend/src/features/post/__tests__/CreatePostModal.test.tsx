import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CreatePostModal } from '../components/CreatePostModal';
import { postApi } from '../api/postApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { PostVisibility } from '@/types';
import { toast } from 'sonner';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../api/postApi', () => ({
  postApi: {
    createPost: vi.fn(),
    uploadMultipleMedia: vi.fn(),
  },
}));

describe('CreatePostModal Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      currentUser: {
        userId: 'me-1',
        username: 'kiet',
        fullName: 'Tuấn Kiệt',
        role: 'ROLE_USER',
      },
      isAuthenticated: true,
    });
  });

  it('vô hiệu hóa nút Đăng khi chưa nhập nội dung hoặc ảnh', () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <CreatePostModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    const submitBtn = screen.getByRole('button', { name: 'Đăng' });
    expect(submitBtn).toBeDisabled();
  });

  it('gửi bài viết thành công và đóng modal', async () => {
    const onClose = vi.fn();
    vi.mocked(postApi.createPost).mockResolvedValueOnce({ id: 'post-99' } as any);

    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <CreatePostModal isOpen={true} onClose={onClose} />
      </QueryClientProvider>
    );

    const textarea = screen.getByPlaceholderText('Tuấn Kiệt ơi, bạn đang nghĩ gì thế?');
    fireEvent.change(textarea, { target: { value: 'Hello #FacebookMini!' } });

    const submitBtn = screen.getByRole('button', { name: 'Đăng' });
    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(postApi.createPost).toHaveBeenCalledWith({
        content: 'Hello #FacebookMini!',
        visibility: PostVisibility.PUBLIC,
        mediaUrls: [],
      });
      expect(toast.success).toHaveBeenCalledWith('Đã đăng bài viết mới thành công!');
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('cho phép thêm ảnh mẫu và bật nút Đăng ngay cả khi không nhập chữ', () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <CreatePostModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Ảnh mẫu/i }));
    expect(screen.getByAltText('Preview 0')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đăng' })).not.toBeDisabled();
  });
});
