import { apiClient } from '@/lib/axios';
import {
  AdminPaymentOrder,
  AdminStats,
  AdminUserItem,
  CommentResponse,
  PagedResponse,
  PostResponse,
} from '@/types';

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

  warnUser: async (userId: string, reason: string): Promise<void> => {
    await apiClient.post(`/api/v1/admin/users/${userId}/warn`, { reason });
  },

  getPayments: async (page = 0, size = 10): Promise<PagedResponse<AdminPaymentOrder>> => {
    const response = await apiClient.get('/api/v1/admin/payments', {
      params: { page, size },
    });
    return response.data?.data || response.data;
  },

  getPosts: async (page = 0, size = 10): Promise<PagedResponse<PostResponse>> => {
    const response = await apiClient.get('/api/v1/admin/posts', {
      params: { page, size },
    });
    return response.data?.data || response.data;
  },

  getPost: async (postId: string): Promise<PostResponse> => {
    const response = await apiClient.get(`/api/v1/admin/posts/${postId}`);
    return response.data?.data || response.data;
  },

  deletePost: async (postId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/admin/posts/${postId}`);
  },

  getPostComments: async (postId: string): Promise<CommentResponse[]> => {
    const response = await apiClient.get(`/api/v1/admin/posts/${postId}/comments`);
    const data = response.data?.data || response.data;
    return Array.isArray(data) ? data : (Array.isArray(data?.content) ? data.content : []);
  },

  deleteComment: async (postId: string, commentId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/admin/posts/${postId}/comments/${commentId}`);
  },
};
