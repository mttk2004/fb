import { apiClient } from '@/lib/axios';
import { UserProfile, Gender } from '@/types';

export interface UpdateProfilePayload {
  fullName?: string;
  bio?: string;
  location?: string;
  dob?: string;
  gender?: Gender | string;
}

export const profileApi = {
  getMyProfile: async (): Promise<UserProfile> => {
    const response = await apiClient.get('/api/v1/users/me');
    return response.data?.data || response.data;
  },

  getUserProfile: async (userId: string): Promise<UserProfile> => {
    const response = await apiClient.get(`/api/v1/users/${userId}`);
    return response.data?.data || response.data;
  },

  getProfileByUsername: async (username: string): Promise<UserProfile> => {
    const response = await apiClient.get(`/api/v1/users/username/${username}`);
    return response.data?.data || response.data;
  },

  updateProfile: async (payload: UpdateProfilePayload): Promise<UserProfile> => {
    const response = await apiClient.put('/api/v1/users/me', payload);
    return response.data?.data || response.data;
  },

  updateAvatar: async (avatarUrl: string): Promise<void> => {
    await apiClient.patch('/api/v1/users/me/avatar', { avatarUrl });
  },

  updateCover: async (coverUrl: string): Promise<void> => {
    await apiClient.patch('/api/v1/users/me/cover', { coverUrl });
  },
};
