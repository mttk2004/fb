import { apiClient } from '@/lib/axios';
import { AdminStats, AdminUserItem, PagedResponse, PostResponse } from '@/types';

export const adminApi = {
  getStats: async (): Promise<AdminStats> => {
    const response = await apiClient.get('/api/v1/admin/stats');
    return response.data?.data || response.data;
  },

  getUsers: async (page = 0, size = 10): Promise<PagedResponse<AdminUserItem>> => {
    const response = await apiClient.get('/api/v1/admin/users', {
      params: { page, size },
    });
    return response.data?.data || response.data;
  },

  updateUserStatus: async (userId: string, active: boolean): Promise<void> => {
    await apiClient.patch(`/api/v1/admin/users/${userId}/status`, null, {
      params: { active },
    });
  },

  getPosts: async (page = 0, size = 10): Promise<PagedResponse<PostResponse>> => {
    const response = await apiClient.get('/api/v1/admin/posts', {
      params: { page, size },
    });
    return response.data?.data || response.data;
  },

  deletePost: async (postId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/admin/posts/${postId}`);
  },
};
