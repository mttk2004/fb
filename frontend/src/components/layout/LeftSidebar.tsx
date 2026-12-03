import React from 'react';
import { Home, Users, Bookmark, Settings, ShieldCheck, User } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { TrendingHashtagsWidget } from '@/features/post/components/TrendingHashtagsWidget';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';

interface LeftSidebarProps {
  activeTab: 'feed' | 'friends' | 'profile' | 'none';
  setActiveTab: (tab: 'feed' | 'friends' | 'profile') => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  setActiveTab,
}) => {
  const { currentUser } = useAuthStore();

  if (!currentUser) {
    return (
      <aside className="w-64 xl:w-72 hidden md:block shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto p-3 space-y-4">
        <div className="p-4 rounded-xl bg-surface-light dark:bg-surface-dark border border-divider-light/60 dark:border-divider-dark space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-fb-primary">
            <User className="w-4 h-4" />
            Khách vãng lai
          </div>
          <p className="text-xs text-slate-500">
            Hãy đăng nhập hoặc tạo tài khoản để trải nghiệm toàn bộ bảng tin, kết bạn và tương tác.
          </p>
        </div>
        <TrendingHashtagsWidget />
      </aside>
    );
  }

  return (
    <aside className="w-64 xl:w-72 hidden md:block shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto p-3 space-y-4">
      {/* User profile shortcut */}
      <button
        onClick={() => setActiveTab('profile')}
        className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-colors text-left ${
          activeTab === 'profile'
            ? 'bg-fb-primary/10 text-fb-primary font-semibold'
            : 'hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
        }`}
      >
        <Avatar src={currentUser.avatarUrl} name={currentUser.fullName || currentUser.username} size="md" isVerified={currentUser.isVerified} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm truncate flex items-center gap-1">
            <span className="truncate">{currentUser.fullName || currentUser.username}</span>
            {currentUser.isVerified && <VerifiedBadge size="sm" />}
          </p>
          <p className="text-xs text-slate-500 truncate">@{currentUser.username}</p>
        </div>
      </button>

      {/* Main navigation links */}
      <div className="space-y-1">
        <button
          onClick={() => setActiveTab('feed')}
          className={`w-full flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
            activeTab === 'feed'
              ? 'bg-fb-primary/10 text-fb-primary font-semibold'
              : 'hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          <Home className="w-5 h-5 text-fb-primary" />
          Bảng tin (Newsfeed)
        </button>

        <button
          onClick={() => setActiveTab('friends')}
          className={`w-full flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
            activeTab === 'friends'
              ? 'bg-fb-primary/10 text-fb-primary font-semibold'
              : 'hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          <Users className="w-5 h-5 text-blue-500" />
          Bạn bè (Social Graph)
        </button>

        <button
          onClick={() => setActiveTab('profile')}
          className={`w-full flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
            activeTab === 'profile'
              ? 'bg-fb-primary/10 text-fb-primary font-semibold'
              : 'hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          <User className="w-5 h-5 text-emerald-500" />
          Trang cá nhân (Profile)
        </button>
      </div>

      <div className="h-px bg-divider-light/60 dark:bg-divider-dark" />

      {/* Trending Hashtags Widget */}
      <TrendingHashtagsWidget />

      {/* Microservices Architecture Footer */}
      <div className="px-2 text-caption text-slate-400 space-y-1">
        <div className="flex items-center gap-1 text-slate-500 font-semibold">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          Spring Boot Microservices v2
        </div>
        <p>API Gateway · Auth · User · Friend · Post · Media · Notif · Search</p>
        <p>© 2026 Facebook Mini · Mai Trần Tuấn Kiệt</p>
      </div>
    </aside>
  );
};
