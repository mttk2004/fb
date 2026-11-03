import { apiClient } from '@/lib/axios';

export interface UserSearchResult {
  id: string;
  userId: string;
  username: string;
  fullName: string;
  avatarUrl?: string | null;
  isVerified?: boolean;
}

export interface PostSearchResult {
  id: string;
  userId: string;
  authorName?: string;
  authorAvatarUrl?: string | null;
  content: string;
  mediaUrls?: string[];
  createdAt?: string;
}

export const searchApi = {
  searchUsers: async (query: string, page = 0, size = 10): Promise<UserSearchResult[]> => {
    if (!query.trim()) return [];
    try {
      const response = await apiClient.get('/api/v1/search/users', {
        params: { q: query.trim(), page, size },
      });
      const data = response.data?.data;
      const rawList = data?.content || (Array.isArray(data) ? data : []);
      return rawList.map((item: any) => ({
        ...item,
        isVerified: Boolean(item.isVerified),
      }));
    } catch {
      return [];
    }
  },

  searchPosts: async (query: string, page = 0, size = 10): Promise<PostSearchResult[]> => {
    if (!query.trim()) return [];
    try {
      const response = await apiClient.get('/api/v1/search/posts', {
        params: { q: query.trim(), page, size },
      });
      const data = response.data?.data;
      return data?.content || (Array.isArray(data) ? data : []);
    } catch {
      return [];
    }
  },
};
