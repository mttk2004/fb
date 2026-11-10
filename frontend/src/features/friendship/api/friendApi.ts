import { apiClient } from '@/lib/axios';
import { FriendProfileItem, FriendResponse, FriendshipStatus, PagedResponse } from '@/types';

const normalizeFriend = (raw: any): FriendResponse => {
  const rawUsername = raw.friend?.username || raw.username;
  return {
    friendshipId: raw.friendshipId || raw.userId || raw.id || 'f-' + Math.random(),
    friend: {
      id: raw.friend?.id || raw.userId || raw.id,
      username: rawUsername || raw.userId,
      fullName: raw.friend?.fullName || raw.displayName || 'Người dùng',
      displayName: raw.displayName || raw.friend?.fullName || 'Người dùng',
      avatarUrl: raw.friend?.avatarUrl || raw.avatarUrl,
      isVerified: Boolean(raw.friend?.isVerified ?? raw.isVerified),
    },
    status: raw.status || FriendshipStatus.ACCEPTED,
    mutualFriendsCount:
      raw.mutualFriendsCount !== undefined && raw.mutualFriendsCount !== null
        ? Number(raw.mutualFriendsCount)
        : undefined,
    createdAt: raw.createdAt,
  };
};

export const friendApi = {
  // Friends list (Offset pagination)
  getFriends: async (page = 0, size = 10, q?: string): Promise<PagedResponse<FriendResponse>> => {
    const params: Record<string, any> = { page, size };
    if (q && q.trim()) params.q = q.trim();
    const response = await apiClient.get('/api/v1/friends', { params });
    const data = response.data?.data || response.data;
    const list = data?.content || (Array.isArray(data) ? data : []);
    const content = list.map(normalizeFriend);
    return {
      content,
      page: data?.page || 0,
      size: data?.size || size,
      totalElements: data?.totalElements || content.length,
      totalPages: data?.totalPages || 1,
      last: Boolean(data?.last),
    };
  },

  // Pending friend requests
  getPendingRequests: async (page = 0, size = 10): Promise<PagedResponse<FriendResponse>> => {
    const response = await apiClient.get('/api/v1/friends/requests/pending', { params: { page, size } });
    const data = response.data?.data || response.data;
    const list = data?.content || (Array.isArray(data) ? data : []);
    const content = list.map((item: any) => ({
      ...normalizeFriend(item),
      status: FriendshipStatus.PENDING_RECEIVED,
    }));
    return {
      content,
      page: data?.page || 0,
      size: data?.size || size,
      totalElements: data?.totalElements || content.length,
      totalPages: data?.totalPages || 1,
      last: Boolean(data?.last),
    };
  },

  // Sent friend requests (requests current user sent out)
  getSentRequests: async (page = 0, size = 20): Promise<PagedResponse<FriendResponse>> => {
    const response = await apiClient.get('/api/v1/friends/requests/sent', { params: { page, size } });
    const data = response.data?.data || response.data;
    const list = data?.content || (Array.isArray(data) ? data : []);
    const content = list.map((item: any) => ({
      ...normalizeFriend(item),
      status: FriendshipStatus.PENDING_SENT,
    }));
    return {
      content,
      page: data?.page || 0,
      size: data?.size || size,
      totalElements: data?.totalElements || content.length,
      totalPages: data?.totalPages || 1,
      last: Boolean(data?.last),
    };
  },

  // Pending friend requests count (for Top Navbar badge)
  getPendingCount: async (): Promise<number> => {
    const response = await apiClient.get('/api/v1/friends/requests/pending/count');
    const val = response.data?.data;
    if (typeof val === 'number') return val;
    if (val && typeof val.count === 'number') return val.count;
    return typeof response.data?.count === 'number' ? response.data.count : 0;
  },

  // Friend suggestions
  getSuggestions: async (): Promise<FriendResponse[]> => {
    const response = await apiClient.get('/api/v1/friends/suggestions');
    const data = response.data?.data || response.data;
    const list = data?.content || (Array.isArray(data) ? data : []);
    return list.map((item: any) => ({
      ...normalizeFriend(item),
      status: FriendshipStatus.NONE,
    }));
  },

  // Relationship status with a user
  getStatus: async (targetUserId: string): Promise<FriendshipStatus> => {
    const response = await apiClient.get(`/api/v1/friends/status/${targetUserId}`);
    return response.data?.data?.status || response.data?.status || FriendshipStatus.NONE;
  },

  // Send friend request
  sendRequest: async (receiverId: string): Promise<void> => {
    await apiClient.post(`/api/v1/friends/requests/${receiverId}`);
  },

  // Accept incoming friend request
  acceptRequest: async (requesterId: string): Promise<void> => {
    await apiClient.post(`/api/v1/friends/requests/${requesterId}/accept`);
  },

  // Reject incoming friend request
  rejectRequest: async (requesterId: string): Promise<void> => {
    await apiClient.post(`/api/v1/friends/requests/${requesterId}/reject`);
  },

  // Cancel sent friend request
  cancelRequest: async (receiverId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/friends/requests/${receiverId}/cancel`);
  },

  // Unfriend
  unfriend: async (friendId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/friends/${friendId}`);
  },

  // Friends of target user
  getFriendsOfUser: async (targetUserId: string, page = 0, size = 20, q?: string): Promise<PagedResponse<FriendProfileItem>> => {
    const params: Record<string, any> = { page, size };
    if (q && q.trim()) params.q = q.trim();
    const response = await apiClient.get(`/api/v1/friends/${targetUserId}`, { params });
    const data = response.data?.data || response.data;
    const list = data?.content || (Array.isArray(data) ? data : []);
    return {
      content: list.map((item: any) => ({
        ...item,
        isVerified: Boolean(item.isVerified),
      })),
      page: data?.page || 0,
      size: data?.size || size,
      totalElements: data?.totalElements || list.length,
      totalPages: data?.totalPages || 1,
      last: Boolean(data?.last),
    };
  },

  // Friends count of target user
  countFriendsOfUser: async (targetUserId: string): Promise<number> => {
    const response = await apiClient.get(`/api/v1/friends/${targetUserId}/count`);
    const val = response.data?.data;
    return typeof val === 'number' ? val : 0;
  },

  // Friends count of current logged-in user
  countMyFriends: async (): Promise<number> => {
    const response = await apiClient.get('/api/v1/friends/count');
    const val = response.data?.data;
    return typeof val === 'number' ? val : 0;
  },

  // Mutual friends list
  getMutualFriends: async (targetUserId: string, page = 0, size = 20): Promise<PagedResponse<FriendProfileItem>> => {
    const response = await apiClient.get(`/api/v1/friends/${targetUserId}/mutual`, { params: { page, size } });
    const data = response.data?.data || response.data;
    const list = data?.content || (Array.isArray(data) ? data : []);
    return {
      content: list.map((item: any) => ({
        ...item,
        isVerified: Boolean(item.isVerified),
      })),
      page: data?.page || 0,
      size: data?.size || size,
      totalElements: data?.totalElements || list.length,
      totalPages: data?.totalPages || 1,
      last: Boolean(data?.last),
    };
  },

  // Mutual friends count
  countMutualFriends: async (targetUserId: string): Promise<number> => {
    const response = await apiClient.get(`/api/v1/friends/${targetUserId}/mutual/count`);
    const val = response.data?.data;
    return typeof val === 'number' ? val : 0;
  },

  // Block user
  blockUser: async (blockedId: string): Promise<void> => {
    await apiClient.post(`/api/v1/friends/blocks/${blockedId}`);
  },

  // Unblock user
  unblockUser: async (blockedId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/friends/blocks/${blockedId}`);
  },

  // Get blocked users list
  getBlockedUsers: async (page = 0, size = 20): Promise<PagedResponse<FriendResponse>> => {
    const response = await apiClient.get('/api/v1/friends/blocks', {
      params: { page, size },
    });
    const data = response.data?.data || response.data;
    const list = data?.content || (Array.isArray(data) ? data : []);
    const content = list.map((item: any) => ({
      ...normalizeFriend(item),
      status: FriendshipStatus.BLOCKED_BY_ME,
    }));
    return {
      content,
      page: data?.page || 0,
      size: data?.size || size,
      totalElements: data?.totalElements || content.length,
      totalPages: data?.totalPages || 1,
      last: Boolean(data?.last),
    };
  },

  // Get blocked user IDs set
  getBlockedUserIds: async (): Promise<string[]> => {
    const response = await apiClient.get('/api/v1/friends/blocks/ids');
    const data = response.data?.data;
    return Array.isArray(data) ? data : (data ? Array.from(data) : []);
  },
};
