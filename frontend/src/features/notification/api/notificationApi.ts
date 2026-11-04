import { apiClient } from '@/lib/axios';
import { NotificationResponse } from '@/types';

export const notificationApi = {
  getNotifications: async (page = 0, size = 15): Promise<NotificationResponse[]> => {
    const response = await apiClient.get('/api/v1/notifications', { params: { page, size } });
    const data = response.data?.data || response.data;
    const list = data?.content || (Array.isArray(data) ? data : []);
    return list.map((item: any) => {
      const isSystemWarning =
        item.actionType === 'SYSTEM_WARNING' ||
        item.type === 'SYSTEM_WARNING' ||
        item.actorId === 'admin-system';

      return {
        ...item,
        type: item.type || item.actionType,
        actor: {
          id: item.actor?.id || item.actorId || (isSystemWarning ? 'admin-system' : 'actor'),
          username: isSystemWarning
            ? ''
            : (item.actor?.username || (item.actor?.displayName !== 'User' ? item.actor?.displayName : '') || ''),
          fullName:
            item.actor?.fullName ||
            item.actorName ||
            item.actor?.displayName ||
            (isSystemWarning ? 'Quản Trị Viên Hệ Thống' : 'Người dùng'),
          displayName:
            item.actor?.displayName ||
            item.actorName ||
            item.actor?.fullName ||
            (isSystemWarning ? 'Quản Trị Viên Hệ Thống' : 'Người dùng'),
          avatarUrl: item.actor?.avatarUrl || item.actorAvatarUrl,
          isVerified: isSystemWarning ? true : Boolean(item.actor?.isVerified),
        },
      };
    });
  },

  getUnreadCount: async (): Promise<number> => {
    const response = await apiClient.get('/api/v1/notifications/unread-count');
    const data = response.data?.data;
    if (typeof data === 'number') return data;
    if (data && typeof data.unreadCount === 'number') return data.unreadCount;
    if (data && typeof data.count === 'number') return data.count;
    return typeof response.data?.count === 'number' ? response.data.count : 0;
  },

  markAsRead: async (notificationId: string): Promise<void> => {
    await apiClient.put(`/api/v1/notifications/${notificationId}/read`);
  },

  markAllAsRead: async (): Promise<void> => {
    await apiClient.put('/api/v1/notifications/read-all');
  },

  deleteNotification: async (notificationId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/notifications/${notificationId}`);
  },

  clearAllNotifications: async (): Promise<void> => {
    await apiClient.delete('/api/v1/notifications');
  },
};
