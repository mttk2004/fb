import { Client } from '@stomp/stompjs';
import { WS_BASE_URL } from '@/config/env';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { NotificationResponse, ChatMessage } from '@/types';

export function createNotificationSocket(
  onNotificationReceived: (notification: NotificationResponse) => void,
  onChatReceived?: (chatMessage: ChatMessage) => void
): Client | null {
  const currentUserId = useAuthStore.getState().currentUser?.userId;

  if (!currentUserId) return null;

  try {
    const client = new Client({
      brokerURL: WS_BASE_URL,
      reconnectDelay: 10000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      beforeConnect: () => {
        const freshToken = useAuthStore.getState().accessToken;
        client.connectHeaders = {
          Authorization: `Bearer ${freshToken}`,
        };
      },
      debug: () => {
        // quiet in production
      },
      onConnect: () => {
        client.subscribe(`/topic/user/${currentUserId}/notifications`, (message) => {
          try {
            const data: NotificationResponse = JSON.parse(message.body);
            onNotificationReceived(data);
          } catch {
            // parse error guard
          }
        });

        if (onChatReceived) {
          client.subscribe(`/topic/user/${currentUserId}/chat`, (message) => {
            try {
              const data: ChatMessage = JSON.parse(message.body);
              onChatReceived(data);
            } catch {
              // parse error guard
            }
          });
        }
      },
      onWebSocketError: () => {
        // Silently handle if gateway WS is offline in preview
      },
      onStompError: () => {
        // Silently handle
      },
    });

    client.activate();
    return client;
  } catch {
    return null;
  }
}
