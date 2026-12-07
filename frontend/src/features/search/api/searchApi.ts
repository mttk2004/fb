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

const escapeRegExp = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const searchApi = {
  searchUsers: async (query: string, page = 0, size = 10): Promise<UserSearchResult[]> => {
    const trimmed = query.trim();
    const effectiveQuery = trimmed.startsWith('@') ? trimmed.slice(1).trim() : trimmed;
    if (!effectiveQuery) return [];
    try {
      const response = await apiClient.get('/api/v1/search/users', {
        params: { q: effectiveQuery, page, size },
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
    const trimmed = query.trim();
    if (!trimmed) return [];

    // Elasticsearch standard analyzer strips leading '#' from indexed tokens,
    // so strip leading '#' before sending to backend search and prioritize exact #hashtag matches.
    const isHashtagQuery = trimmed.startsWith('#');
    const normalizedTag = isHashtagQuery ? trimmed.replace(/^#+/, '').trim() : trimmed;
    if (!normalizedTag) return [];

    try {
      const response = await apiClient.get('/api/v1/search/posts', {
        params: { q: normalizedTag, page, size },
      });
      const data = response.data?.data;
      const results: PostSearchResult[] = data?.content || (Array.isArray(data) ? data : []);

      if (isHashtagQuery && results.length > 0) {
        const tagRegex = new RegExp(`#${escapeRegExp(normalizedTag)}`, 'i');
        const hashtagMatches = results.filter((post) => tagRegex.test(post.content || ''));
        if (hashtagMatches.length > 0) {
          return hashtagMatches;
        }
      }

      return results;
    } catch {
      return [];
    }
  },
};
