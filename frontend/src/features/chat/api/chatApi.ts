import { apiClient } from '@/lib/axios';
import { ChatMessage, ConversationSummary } from '@/types';

export interface SendMessagePayload {
  recipientId: string;
  content: string;
}

export const chatApi = {
  sendMessage: async (payload: SendMessagePayload): Promise<ChatMessage> => {
    const response = await apiClient.post('/api/v1/chats/messages', payload);
    return response.data?.data || response.data;
  },

  getMessages: async (otherUserId: string, page = 0, size = 30): Promise<ChatMessage[]> => {
    const response = await apiClient.get(`/api/v1/chats/conversations/${otherUserId}/messages`, {
      params: { page, size },
    });
    const data = response.data?.data || response.data;
    const list = data?.content || (Array.isArray(data) ? data : []);
    return list;
  },

  getConversations: async (): Promise<ConversationSummary[]> => {
    const response = await apiClient.get('/api/v1/chats/conversations');
    const data = response.data?.data || response.data;
    return Array.isArray(data) ? data : [];
  },

  markAsRead: async (otherUserId: string): Promise<void> => {
    await apiClient.put(`/api/v1/chats/conversations/${otherUserId}/read`);
  },

  deleteConversation: async (otherUserId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/chats/conversations/${otherUserId}`);
  },

  getUnreadCount: async (): Promise<number> => {
    const response = await apiClient.get('/api/v1/chats/unread-count');
    const data = response.data?.data;
    if (typeof data === 'number') return data;
    if (data && typeof data.unreadCount === 'number') return data.unreadCount;
    return 0;
  },
};
