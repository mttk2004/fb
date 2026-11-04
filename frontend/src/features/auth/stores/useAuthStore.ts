import { create } from 'zustand';
import { UserProfile } from '@/types';

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  currentUser: UserProfile | null;
  isAuthenticated: boolean;
  gatewayConnected: boolean;
  setGatewayConnected: (status: boolean) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setCurrentUser: (user: UserProfile) => void;
  loginSuccess: (tokens: { accessToken: string; refreshToken: string }, profile: UserProfile) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => {
  const storedAccessToken = localStorage.getItem('fb_access_token');
  const storedRefreshToken = localStorage.getItem('fb_refresh_token');
  const storedUserJson = localStorage.getItem('fb_user_profile');
  let initialUser: UserProfile | null = null;
  try {
    if (storedUserJson) {
      initialUser = JSON.parse(storedUserJson);
      if (initialUser && initialUser.isActive === false) {
        localStorage.removeItem('fb_access_token');
        localStorage.removeItem('fb_refresh_token');
        localStorage.removeItem('fb_user_profile');
        initialUser = null;
      }
    }
  } catch {
    initialUser = null;
  }

  return {
    accessToken: storedAccessToken,
    refreshToken: storedRefreshToken,
    currentUser: initialUser,
    isAuthenticated: Boolean(storedAccessToken),
    gatewayConnected: true,

    setGatewayConnected: (status: boolean) => set({ gatewayConnected: status }),

    setTokens: (accessToken: string, refreshToken: string) => {
      localStorage.setItem('fb_access_token', accessToken);
      localStorage.setItem('fb_refresh_token', refreshToken);
      set({ accessToken, refreshToken, isAuthenticated: true });
    },

    setCurrentUser: (user: UserProfile) => {
      localStorage.setItem('fb_user_profile', JSON.stringify(user));
      set({ currentUser: user });
    },

    loginSuccess: (tokens, profile) => {
      localStorage.setItem('fb_access_token', tokens.accessToken);
      localStorage.setItem('fb_refresh_token', tokens.refreshToken);
      localStorage.setItem('fb_user_profile', JSON.stringify(profile));
      set({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        currentUser: profile,
        isAuthenticated: true,
      });
    },

    logout: () => {
      localStorage.removeItem('fb_access_token');
      localStorage.removeItem('fb_refresh_token');
      localStorage.removeItem('fb_user_profile');
      set({
        accessToken: null,
        refreshToken: null,
        currentUser: null,
        isAuthenticated: false,
      });
    },
  };
});
