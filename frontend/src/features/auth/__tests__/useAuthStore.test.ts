import { describe, it, expect, beforeEach } from 'vitest';
import { useAuthStore } from '../stores/useAuthStore';
import { UserProfile, Gender } from '@/types';

const mockProfile: UserProfile = {
  userId: 'user-123',
  username: 'testuser',
  fullName: 'Test User',
  role: 'USER',
  gender: Gender.OTHER,
  isVerified: false,
  isActive: true,
};

describe('useAuthStore', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      accessToken: null,
      refreshToken: null,
      currentUser: null,
      isAuthenticated: false,
      gatewayConnected: true,
    });
  });

  it('cập nhật access token và refresh token chính xác khi setTokens', () => {
    useAuthStore.getState().setTokens('access-token-123', 'refresh-token-456');

    const state = useAuthStore.getState();
    expect(state.accessToken).toBe('access-token-123');
    expect(state.refreshToken).toBe('refresh-token-456');
    expect(state.isAuthenticated).toBe(true);
    expect(localStorage.getItem('orbi_access_token')).toBe('access-token-123');
    expect(localStorage.getItem('orbi_refresh_token')).toBe('refresh-token-456');
  });

  it('cập nhật thông tin profile của currentUser và đồng bộ vào localStorage', () => {
    useAuthStore.getState().setCurrentUser(mockProfile);

    const state = useAuthStore.getState();
    expect(state.currentUser).toEqual(mockProfile);
    expect(JSON.parse(localStorage.getItem('orbi_user_profile') || '{}')).toEqual(mockProfile);

    // Cập nhật nâng cấp tích xanh
    const verifiedProfile = { ...mockProfile, isVerified: true };
    useAuthStore.getState().setCurrentUser(verifiedProfile);
    expect(useAuthStore.getState().currentUser?.isVerified).toBe(true);
  });

  it('cập nhật đầy đủ trạng thái đăng nhập khi loginSuccess', () => {
    useAuthStore.getState().loginSuccess(
      { accessToken: 'acc-1', refreshToken: 'ref-1' },
      mockProfile
    );

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.accessToken).toBe('acc-1');
    expect(state.refreshToken).toBe('ref-1');
    expect(state.currentUser?.userId).toBe('user-123');
  });

  it('xóa toàn bộ token và profile khỏi store và localStorage khi logout', () => {
    useAuthStore.getState().loginSuccess(
      { accessToken: 'acc-1', refreshToken: 'ref-1' },
      mockProfile
    );

    useAuthStore.getState().logout();

    const state = useAuthStore.getState();
    expect(state.accessToken).toBeNull();
    expect(state.refreshToken).toBeNull();
    expect(state.currentUser).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(localStorage.getItem('orbi_access_token')).toBeNull();
    expect(localStorage.getItem('orbi_refresh_token')).toBeNull();
    expect(localStorage.getItem('orbi_user_profile')).toBeNull();
  });
});
