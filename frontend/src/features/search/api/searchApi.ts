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
  content: string;
  mediaUrls?: string[];
  createdAt?: string;
}

export const searchApi = {
  searchUsers: async (query: string, page = 0, size = 5): Promise<UserSearchResult[]> => {
    if (!query.trim()) return [];
    try {
      const response = await apiClient.get('/api/v1/search/users', {
        params: { q: query.trim(), page, size },
      });
      const data = response.data?.data;
      return data?.content || (Array.isArray(data) ? data : []);
    } catch {
      return [];
    }
  },

  searchPosts: async (query: string, page = 0, size = 5): Promise<PostSearchResult[]> => {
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
