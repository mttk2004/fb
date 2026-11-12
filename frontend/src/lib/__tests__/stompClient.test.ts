import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createNotificationSocket } from '../stompClient';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { Gender } from '@/types';

vi.mock('@stomp/stompjs', () => {
  return {
    Client: vi.fn().mockImplementation((config) => {
      return {
        ...config,
        connectHeaders: {},
        subscribe: vi.fn(),
        activate: vi.fn(),
        deactivate: vi.fn(),
      };
    }),
  };
});

describe('createNotificationSocket', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      accessToken: null,
      refreshToken: null,
      currentUser: null,
    });
  });

  it('trả về null nếu chưa có currentUser đăng nhập', () => {
    const socket = createNotificationSocket(vi.fn());
    expect(socket).toBeNull();
  });

  it('khởi tạo socket client và dynamically cập nhật accessToken mới nhất qua beforeConnect', () => {
    useAuthStore.setState({
      accessToken: 'initial-token',
      currentUser: {
        userId: 'user-abc',
        username: 'userabc',
        fullName: 'User ABC',
        role: 'USER',
        gender: Gender.OTHER,
        isVerified: false,
        isActive: true,
      },
    });

    const socket = createNotificationSocket(vi.fn());
    expect(socket).not.toBeNull();

    // Giả lập callback beforeConnect được gọi trước khi handshake WebSocket
    if (socket && socket.beforeConnect) {
      socket.beforeConnect(socket);
      expect(socket.connectHeaders.Authorization).toBe('Bearer initial-token');

      // Giả lập Axios vừa refresh token mới vào store
      useAuthStore.setState({ accessToken: 'fresh-rotated-token' });
      socket.beforeConnect(socket);
      // Socket phải nhận token mới, tránh Stale Closure
      expect(socket.connectHeaders.Authorization).toBe('Bearer fresh-rotated-token');
    }
  });
});
