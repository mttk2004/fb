import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TrendingHashtagsWidget } from '../components/TrendingHashtagsWidget';
import { postApi } from '../api/postApi';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('../api/postApi', () => ({
  postApi: {
    getTrendingHashtags: vi.fn(),
  },
}));

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

describe('TrendingHashtagsWidget Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hiển thị danh sách hashtag nổi bật và điều hướng tìm kiếm bài viết khi bấm vào', async () => {
    vi.mocked(postApi.getTrendingHashtags).mockResolvedValue([
      { tag: '#springboot', count: 14 },
      { tag: 'microservices', count: 9 },
    ]);

    render(
      <QueryClientProvider client={createQueryClient()}>
        <TrendingHashtagsWidget />
      </QueryClientProvider>
    );

    expect(await screen.findByText('Chủ đề nổi bật')).toBeInTheDocument();
    expect(screen.getByText('#springboot')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(screen.getByText('#microservices')).toBeInTheDocument();

    fireEvent.click(screen.getByText('#springboot'));
    expect(mockNavigate).toHaveBeenCalledWith('/search?q=%23springboot&tab=posts');
  });

  it('không render gì khi danh sách hashtag rỗng', async () => {
    vi.mocked(postApi.getTrendingHashtags).mockResolvedValue([]);

    const { container } = render(
      <QueryClientProvider client={createQueryClient()}>
        <TrendingHashtagsWidget />
      </QueryClientProvider>
    );

    await vi.waitFor(() => {
      expect(container.firstChild).toBeNull();
    });
  });
});
