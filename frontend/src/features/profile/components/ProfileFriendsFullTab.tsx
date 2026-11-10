import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Users, Sparkles, Loader2, UserCheck, Search, LogIn } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { friendApi } from '@/features/friendship/api/friendApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { FriendProfileItem } from '@/types';

interface ProfileFriendsFullTabProps {
  targetUserId: string;
  isMyProfile: boolean;
  targetUserName?: string;
}

export const ProfileFriendsFullTab: React.FC<ProfileFriendsFullTabProps> = ({
  targetUserId,
  isMyProfile,
  targetUserName = 'Người dùng',
}) => {
  const navigate = useNavigate();
  const { currentUser } = useAuthStore();
  const [activeSubTab, setActiveSubTab] = useState<'all' | 'mutual'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // 1. Tổng số bạn bè (công khai cho cả khách vãng lai)
  const { data: friendsCount = 0 } = useQuery({
    queryKey: ['friends-count', targetUserId],
    queryFn: () => friendApi.countFriendsOfUser(targetUserId),
    enabled: Boolean(targetUserId),
  });

  // 2. Danh sách tất cả bạn bè (công khai cho cả khách vãng lai)
  const { data: allFriendsData, isLoading: isAllFriendsLoading } = useQuery({
    queryKey: ['friends', targetUserId, 0, 50, debouncedQuery],
    queryFn: () => friendApi.getFriendsOfUser(targetUserId, 0, 50, debouncedQuery),
    enabled: Boolean(targetUserId),
  });

  // 3. Số lượng bạn chung (chỉ áp dụng khi đã đăng nhập)
  const { data: mutualCount = 0 } = useQuery({
    queryKey: ['mutual-count', targetUserId],
    queryFn: () => friendApi.countMutualFriends(targetUserId),
    enabled: Boolean(currentUser && targetUserId && !isMyProfile),
  });

  // 4. Danh sách bạn chung (chỉ áp dụng khi đã đăng nhập)
  const { data: mutualFriendsData, isLoading: isMutualLoading } = useQuery({
    queryKey: ['mutual-friends', targetUserId, 0, 50],
    queryFn: () => friendApi.getMutualFriends(targetUserId, 0, 50),
    enabled: Boolean(currentUser && targetUserId && !isMyProfile && mutualCount > 0),
  });

  const allFriends: FriendProfileItem[] = allFriendsData?.content || [];
  const mutualFriends: FriendProfileItem[] = mutualFriendsData?.content || [];

  // Danh sách hiển thị theo sub-tab đang chọn
  const currentList = activeSubTab === 'mutual' ? mutualFriends : allFriends;
  const isLoading = activeSubTab === 'mutual' ? isMutualLoading : isAllFriendsLoading;

  // Lọc theo thanh tìm kiếm
  const filteredList = currentList.filter((friend) =>
    friend.displayName.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className="bg-surface-light dark:bg-surface-dark rounded-xl p-5 shadow-card border border-divider-light/60 dark:border-divider-dark space-y-4">
      {/* Header Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-divider-light/60 dark:border-divider-dark pb-3">
        {/* Sub-tabs */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveSubTab('all')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              activeSubTab === 'all'
                ? 'bg-fb-primary text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Tất cả bạn bè ({friendsCount})</span>
          </button>

          {!isMyProfile && mutualCount > 0 && (
            <button
              onClick={() => setActiveSubTab('mutual')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeSubTab === 'mutual'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs ring-2 ring-blue-300 dark:ring-blue-800'
                  : 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Bạn chung ({mutualCount})</span>
            </button>
          )}
        </div>

        {/* Search input */}
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm bạn bè..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border-none text-xs text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-fb-primary"
          />
        </div>
      </div>

      {/* Banner dành cho khách vãng lai */}
      {!currentUser && (
        <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-blue-800 dark:text-blue-200">
            <Users className="w-4 h-4 text-fb-primary shrink-0" />
            <span>
              Đăng nhập để xem bạn chung và kết nối với bạn bè của <strong>{targetUserName}</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`)}
            className="px-3 py-1.5 rounded-lg bg-fb-primary hover:bg-fb-primary-hover text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Đăng nhập ngay</span>
          </button>
        </div>
      )}

      {/* Hiển thị banner highlight nếu đang ở tab Bạn chung */}
      {activeSubTab === 'mutual' && (
        <div className="p-3 rounded-xl bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-purple-500/10 border border-blue-300/40 dark:border-blue-700/40 flex items-center gap-2.5 text-xs text-blue-800 dark:text-blue-200">
          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
          <span>
            Dưới đây là <strong>{mutualCount} người bạn chung</strong> giữa bạn và{' '}
            <strong>{targetUserName}</strong>.
          </span>
        </div>
      )}

      {/* Grid danh sách bạn bè */}
      {isLoading ? (
        <div className="p-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Đang tải danh sách bạn bè...</span>
        </div>
      ) : filteredList.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 dark:bg-slate-900/40 rounded-xl">
          {searchQuery
            ? 'Không tìm thấy bạn bè nào khớp với từ khóa tìm kiếm.'
            : activeSubTab === 'mutual'
            ? 'Không có bạn chung nào.'
            : `${targetUserName} chưa có bạn bè nào.`}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredList.map((friend) => (
            <div
              key={friend.userId}
              onClick={() => navigate(`/profile/${friend.username || friend.userId}`)}
              className="flex items-center justify-between p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-divider-light/60 dark:border-divider-dark cursor-pointer transition-all group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  src={friend.avatarUrl}
                  name={friend.displayName}
                  size="md"
                  isVerified={friend.isVerified}
                  className="transition-all shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-semibold text-xs text-slate-900 dark:text-slate-100 truncate group-hover:text-fb-primary transition-colors flex items-center gap-1">
                    <span className="truncate">{friend.displayName}</span>
                    <VerifiedBadge isVerified={friend.isVerified} size="xs" />
                  </p>
                  <p className="text-caption text-slate-400 truncate">
                    Xem trang cá nhân
                  </p>
                </div>
              </div>

              <div className="shrink-0 pl-2">
                <span className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 text-caption font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1 shadow-2xs">
                  <UserCheck className="w-3 h-3 text-fb-primary" />
                  <span>Bạn bè</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
