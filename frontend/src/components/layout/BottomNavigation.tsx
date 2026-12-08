import React from 'react';
import { Home, Users, Bell, User } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { friendApi } from '@/features/friendship/api/friendApi';
import { notificationApi } from '@/features/notification/api/notificationApi';

interface BottomNavigationProps {
  activeTab: 'feed' | 'friends' | 'profile' | 'none';
  setActiveTab: (tab: 'feed' | 'friends' | 'profile') => void;
}

export const BottomNavigation: React.FC<BottomNavigationProps> = ({
  activeTab,
  setActiveTab,
}) => {
  const { data: pendingCount = 0 } = useQuery({
    queryKey: ['friends', 'pending-count'],
    queryFn: () => friendApi.getPendingCount(),
  });

  const { data: unreadNotifCount = 0 } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationApi.getUnreadCount(),
  });

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 h-14 bg-surface-light/95 dark:bg-surface-dark/95 backdrop-blur-sm border-t border-divider-light dark:border-divider-dark z-40 flex items-center justify-around px-2">
      <button
        onClick={() => setActiveTab('feed')}
        className={`flex flex-col items-center justify-center flex-1 h-full transition-colors ${
          activeTab === 'feed' ? 'text-orbi-primary font-semibold' : 'text-orbi-muted dark:text-[#9A9086]'
        }`}
      >
        <Home className="w-5 h-5" />
        <span className="text-micro mt-0.5">Bảng tin</span>
      </button>

      <button
        onClick={() => setActiveTab('friends')}
        className={`flex flex-col items-center justify-center flex-1 h-full relative transition-colors ${
          activeTab === 'friends' ? 'text-orbi-primary font-semibold' : 'text-orbi-muted dark:text-[#9A9086]'
        }`}
      >
        <div className="relative">
          <Users className="w-5 h-5" />
          {pendingCount > 0 && (
            <span className="absolute -top-1 -right-2 bg-orbi-primary text-white text-micro font-bold rounded-full h-3.5 min-w-[14px] px-0.5 flex items-center justify-center">
              {pendingCount}
            </span>
          )}
        </div>
        <span className="text-micro mt-0.5">Bạn bè</span>
      </button>

      <button
        onClick={() => setActiveTab('profile')}
        className={`flex flex-col items-center justify-center flex-1 h-full transition-colors ${
          activeTab === 'profile' ? 'text-orbi-primary font-semibold' : 'text-orbi-muted dark:text-[#9A9086]'
        }`}
      >
        <User className="w-5 h-5" />
        <span className="text-micro mt-0.5">Cá nhân</span>
      </button>
    </nav>
  );
};
