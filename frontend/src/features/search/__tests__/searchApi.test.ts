import { describe, it, expect, vi, beforeEach } from 'vitest';
import { searchApi } from '../api/searchApi';
import { apiClient } from '@/lib/axios';

vi.mock('@/lib/axios', () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

describe('searchApi — Hashtag & Mention normalization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('tự động bỏ dấu # khi tìm bài viết theo hashtag và ưu tiên bài chứa đúng #hashtag', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        data: {
          content: [
            { id: '1', userId: 'u1', content: 'Học kiến trúc #Microservices trên Orbi' },
            { id: '2', userId: 'u2', content: 'Bài viết chỉ nhắc chữ Microservices không có hashtag' },
          ],
        },
      },
    } as never);

    const results = await searchApi.searchPosts('#Microservices', 0, 30);

    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/search/posts', {
      params: { q: 'Microservices', page: 0, size: 30 },
    });
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('1');
  });

  it('trả về danh sách rỗng nếu chỉ nhập mỗi dấu # hoặc chuỗi rỗng', async () => {
    expect(await searchApi.searchPosts('#')).toEqual([]);
    expect(await searchApi.searchPosts('   ')).toEqual([]);
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it('bỏ dấu @ khi tìm kiếm người dùng theo @username', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        data: {
          content: [{ id: 'u1', userId: 'u1', username: 'kiettest', fullName: 'Nguyễn Tuấn Kiệt', isVerified: false }],
        },
      },
    } as never);

    const users = await searchApi.searchUsers('@kiettest', 0, 10);

    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/search/users', {
      params: { q: 'kiettest', page: 0, size: 10 },
    });
    expect(users).toHaveLength(1);
    expect(users[0].username).toBe('kiettest');
  });
});
