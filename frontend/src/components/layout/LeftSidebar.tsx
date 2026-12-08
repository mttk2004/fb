import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Home, Users, Shield, User } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { TrendingHashtagsWidget } from '@/features/post/components/TrendingHashtagsWidget';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { friendApi } from '@/features/friendship/api/friendApi';

interface LeftSidebarProps {
  activeTab: 'feed' | 'friends' | 'profile' | 'none';
  setActiveTab: (tab: 'feed' | 'friends' | 'profile') => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  setActiveTab,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, isAuthenticated } = useAuthStore();

  // Dùng chung cache queryKey ['friends', 'pending-count'] với TopNavbar, tránh nhân đôi polling
  const { data: pendingFriendsCount = 0 } = useQuery({
    queryKey: ['friends', 'pending-count'],
    queryFn: () => friendApi.getPendingCount(),
    enabled: isAuthenticated,
    staleTime: 30_000,
  });

  const isPrivacyActive =
    location.pathname === '/settings/blocking' || location.pathname === '/change-password';

  if (!currentUser) {
    return (
      <aside className="w-60 xl:w-64 hidden md:flex flex-col shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] py-5 pr-2">
        <div className="flex-1 overflow-y-auto space-y-4">
          <div className="p-4 rounded-2xl bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark space-y-2.5 shadow-card">
            <div className="flex items-center gap-2 text-xs font-bold text-orbi-primary">
              <User className="w-4 h-4" />
              Khách vãng lai
            </div>
            <p className="text-xs text-orbi-muted dark:text-[#B5ABA1] leading-relaxed">
              Hãy đăng nhập hoặc tạo tài khoản để trải nghiệm toàn bộ bảng tin, kết bạn và tương tác.
            </p>
          </div>
          <TrendingHashtagsWidget />
        </div>

        <div className="mt-auto pt-4 shrink-0 border-t border-divider-light/60 dark:border-divider-dark px-2 text-[11px] text-orbi-muted/75 dark:text-[#8E847A] space-y-0.5">
          <p className="font-medium">Orbi Network · Microservices v2</p>
          <p>© 2026 Mai Trần Tuấn Kiệt</p>
        </div>
      </aside>
    );
  }

  return (
    <aside className="w-60 xl:w-64 hidden md:flex flex-col shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] py-5 pr-2">
      <div className="flex-1 overflow-y-auto space-y-4">
        {/* User profile mini-card */}
        <button
          onClick={() => setActiveTab('profile')}
          className="w-full p-4 rounded-2xl bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark hover:border-orbi-primary/40 transition-all text-left shadow-card group cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <Avatar
              src={currentUser.avatarUrl}
              name={currentUser.fullName || currentUser.username}
              size="md"
              isVerified={currentUser.isVerified}
            />
            <div className="min-w-0 flex-1">
              <p className="font-display font-semibold text-sm text-orbi-ink dark:text-[#F5F1EB] truncate flex items-center gap-1 group-hover:text-orbi-primary transition-colors">
                <span className="truncate">{currentUser.fullName || currentUser.username}</span>
                {currentUser.isVerified && <VerifiedBadge size="sm" />}
              </p>
              <p className="text-xs text-orbi-muted dark:text-[#9A9086] truncate">@{currentUser.username}</p>
            </div>
          </div>
        </button>

        {/* Main navigation pills */}
        <nav className="space-y-1">
          <button
            onClick={() => setActiveTab('feed')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'feed' && !isPrivacyActive
                ? 'bg-orbi-primary text-white shadow-xs'
                : 'hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark text-orbi-muted dark:text-[#C8BEB4]'
            }`}
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>Bảng tin</span>
          </button>

          <button
            onClick={() => setActiveTab('friends')}
            className={`w-full flex items-center justify-between px-4 py-2.5 rounded-full text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'friends'
                ? 'bg-orbi-primary text-white shadow-xs'
                : 'hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark text-orbi-muted dark:text-[#C8BEB4]'
            }`}
          >
            <span className="flex items-center gap-3">
              <Users className="w-4 h-4 shrink-0" />
              <span>Bạn bè</span>
            </span>
            {pendingFriendsCount > 0 && (
              <span
                className={`text-xs font-bold px-1.5 rounded-full ${
                  activeTab === 'friends'
                    ? 'text-white/90'
                    : 'text-orbi-primary'
                }`}
              >
                {pendingFriendsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('profile')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-orbi-primary text-white shadow-xs'
                : 'hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark text-orbi-muted dark:text-[#C8BEB4]'
            }`}
          >
            <User className="w-4 h-4 shrink-0" />
            <span>Trang cá nhân</span>
          </button>

          <button
            onClick={() => navigate('/settings/blocking')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-semibold transition-all cursor-pointer ${
              isPrivacyActive
                ? 'bg-orbi-primary text-white shadow-xs'
                : 'hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark text-orbi-muted dark:text-[#C8BEB4]'
            }`}
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span>Quyền riêng tư</span>
          </button>
        </nav>

        {/* Trending Hashtags Widget */}
        <TrendingHashtagsWidget />
      </div>

      {/* Subtle footer pinned to bottom of left sidebar */}
      <div className="mt-auto pt-4 shrink-0 border-t border-divider-light/60 dark:border-divider-dark px-2 text-[11px] text-orbi-muted/75 dark:text-[#8E847A] space-y-0.5">
        <p className="font-medium">Orbi Network · Microservices v2</p>
        <p>© 2026 Mai Trần Tuấn Kiệt</p>
      </div>
    </aside>
  );
};
