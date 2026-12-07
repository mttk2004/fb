import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SearchPage } from '../pages/SearchPage';
import { searchApi } from '../api/searchApi';
import { formatFullDateTime } from '@/lib/utils';

vi.mock('../api/searchApi', () => ({
  searchApi: {
    searchUsers: vi.fn(),
    searchPosts: vi.fn(),
  },
}));

describe('SearchPage', () => {
  const renderSearch = (initialEntry: string) => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/search" element={<SearchPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hiển thị kết quả người dùng và chuyển sang tab Bài viết kèm tooltip thời gian', async () => {
    const postTime = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    vi.mocked(searchApi.searchUsers).mockResolvedValueOnce([
      {
        id: 'u-1',
        username: 'minh_orbi',
        fullName: 'Minh Quân',
        isVerified: true,
      } as never,
    ]);
    vi.mocked(searchApi.searchPosts).mockResolvedValueOnce([
      {
        id: 'p-1',
        authorName: '',
        content: 'Khám phá kiến trúc microservices trên Orbi',
        createdAt: postTime,
      } as never,
    ]);

    renderSearch('/search?q=orbi');

    expect(screen.getByText('Tìm kiếm trên Orbi')).toBeInTheDocument();
    expect(await screen.findByText('Minh Quân')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();

    // Chuyển sang tab Bài viết
    fireEvent.click(screen.getByRole('button', { name: /Bài viết/i }));
    expect(await screen.findByText('Khám phá kiến trúc microservices trên Orbi')).toBeInTheDocument();
    expect(screen.getByText('Người dùng Orbi')).toBeInTheDocument();

    const timeEl = screen.getByText(/2 giờ trước/i);
    expect(timeEl).toHaveAttribute('title', formatFullDateTime(postTime));
  });

  it('tự động chọn tab Bài viết khi truy vấn bắt đầu bằng #hashtag', async () => {
    vi.mocked(searchApi.searchUsers).mockResolvedValueOnce([]);
    vi.mocked(searchApi.searchPosts).mockResolvedValueOnce([
      {
        id: 'p-hash',
        authorName: 'Lan Anh',
        content: 'Học #springcloud thật thú vị',
      } as never,
    ]);

    renderSearch('/search?q=%23springcloud');

    expect(await screen.findByText('Học #springcloud thật thú vị')).toBeInTheDocument();
  });

  it('gửi từ khóa mới từ thanh tìm kiếm gọi lại searchApi', async () => {
    vi.mocked(searchApi.searchUsers).mockResolvedValue([]);
    vi.mocked(searchApi.searchPosts).mockResolvedValue([]);

    renderSearch('/search');

    const input = screen.getByPlaceholderText('Tìm kiếm người dùng, bài viết, #hashtag...');
    fireEvent.change(input, { target: { value: 'kafka' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

    await waitFor(() => {
      expect(searchApi.searchUsers).toHaveBeenCalledWith('kafka', 0, 30);
      expect(searchApi.searchPosts).toHaveBeenCalledWith('kafka', 0, 30);
    });
  });
});
