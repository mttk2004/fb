import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  Home,
  Users,
  Bell,
  MessageCircle,
  Sun,
  Moon,
  LogOut,
  User as UserIcon,
  ChevronDown,
  X,
  KeyRound,
  FileText,
  BadgeCheck,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VerifiedBadgeModal } from '@/features/payment/components/VerifiedBadgeModal';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { useThemeStore } from '@/features/theme/useThemeStore';
import { NotificationPopover } from '@/features/notification/components/NotificationPopover';
import { notificationApi } from '@/features/notification/api/notificationApi';
import { ChatConversationsPopover } from '@/features/chat/components/ChatConversationsPopover';
import { chatApi } from '@/features/chat/api/chatApi';
import { friendApi } from '@/features/friendship/api/friendApi';
import { searchApi, UserSearchResult } from '@/features/search/api/searchApi';
import { formatRelativeTime, cn } from '@/lib/utils';

interface TopNavbarProps {
  activeTab: 'feed' | 'friends' | 'profile' | 'none';
  setActiveTab: (tab: 'feed' | 'friends' | 'profile') => void;
  onOpenAuthModal: () => void;
  onSelectUser?: (userId: string) => void;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  activeTab,
  setActiveTab,
  onOpenAuthModal,
  onSelectUser,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, isAuthenticated, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isVerifiedModalOpen, setIsVerifiedModalOpen] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [searchTab, setSearchTab] = useState<'users' | 'posts'>('users');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const { data: searchResults = [] } = useQuery({
    queryKey: ['search', 'users', debouncedQuery],
    queryFn: () => searchApi.searchUsers(debouncedQuery),
    enabled: debouncedQuery.length > 0,
  });

  const { data: postSearchResults = [] } = useQuery({
    queryKey: ['search', 'posts', debouncedQuery],
    queryFn: () => searchApi.searchPosts(debouncedQuery, 0, 10),
    enabled: debouncedQuery.length > 0 && searchTab === 'posts',
  });

  // Khử trùng lặp kết quả tìm kiếm theo username hoặc userId
  const uniqueSearchResults = useMemo(() => {
    const seen = new Set<string>();
    return searchResults.filter((user) => {
      const key = (user.username || user.userId || user.id || '').toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [searchResults]);

  // Badge 1: Unread notifications count
  const { data: unreadNotifCount = 0 } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationApi.getUnreadCount(),
    enabled: isAuthenticated,
    refetchInterval: 15000,
  });

  // Badge 1b: Unread chat messages count
  const { data: unreadChatCount = 0 } = useQuery({
    queryKey: ['chat', 'unread-count'],
    queryFn: () => chatApi.getUnreadCount(),
    enabled: isAuthenticated,
    refetchInterval: 10000,
  });

  // Badge 2: Pending friend requests count
  const { data: pendingFriendsCount = 0 } = useQuery({
    queryKey: ['friends', 'pending-count'],
    queryFn: () => friendApi.getPendingCount(),
    enabled: isAuthenticated,
    refetchInterval: 15000,
  });

  const handleUserClick = (userId: string) => {
    if (onSelectUser) {
      onSelectUser(userId);
    } else {
      navigate(`/profile/${userId}`);
    }
    setIsSearchFocused(false);
    setSearchQuery('');
  };

  const handlePostClick = (postId: string) => {
    setIsSearchFocused(false);
    setSearchQuery('');
    navigate(`/posts/${postId}`);
  };

  return (
    <header className="sticky top-0 z-40 h-14 bg-surface-light dark:bg-surface-dark border-b border-divider-light/60 dark:border-divider-dark px-4 shadow-xs">
      <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-4">
        {/* Left: Brand Logo & Search */}
        <div className="flex items-center gap-6 lg:gap-8">
          <div
            onClick={() => setActiveTab('feed')}
            className="flex items-center gap-2.5 cursor-pointer select-none shrink-0 group"
          >
            <div className="w-10 h-10 rounded-full bg-fb-primary text-white flex items-center justify-center font-black text-[32px] leading-none pt-1 pr-0.5 shadow-sm group-hover:brightness-105 transition-all">
              f
            </div>
            <span className="font-bold text-xl tracking-tight text-fb-primary hidden sm:inline">
              facebook<span className="text-slate-700 dark:text-slate-200 text-sm font-medium ml-1">mini</span>
            </span>
          </div>

          <div className="relative hidden md:block w-72 lg:w-96">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  setIsSearchFocused(false);
                  navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
                }
              }}
              placeholder="Tìm kiếm người dùng hoặc bài viết..."
              className="w-full h-9 pl-9 pr-8 rounded-full bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 border-none focus:outline-hidden focus:ring-2 focus:ring-fb-primary/40 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Live Search Results Dropdown */}
            {isSearchFocused && debouncedQuery && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsSearchFocused(false)}
                />
                <div className="absolute left-0 top-full mt-1.5 w-90 sm:w-96 bg-surface-light dark:bg-surface-dark rounded-xl shadow-popover border border-divider-light/60 dark:border-divider-dark p-2 z-50 max-h-96 overflow-y-auto">
                  {/* Search tab switcher */}
                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg mb-2">
                    <button
                      type="button"
                      onClick={() => setSearchTab('users')}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-colors ${
                        searchTab === 'users'
                          ? 'bg-white dark:bg-slate-700 text-fb-primary shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Mọi người ({uniqueSearchResults.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchTab('posts')}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-colors ${
                        searchTab === 'posts'
                          ? 'bg-white dark:bg-slate-700 text-fb-primary shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Bài viết ({postSearchResults.length})
                    </button>
                  </div>

                  {searchTab === 'users' ? (
                    uniqueSearchResults.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400">
                        Không tìm thấy người dùng nào phù hợp.
                      </div>
                    ) : (
                      uniqueSearchResults.map((user: UserSearchResult) => (
                        <div
                          key={user.id || user.userId}
                          onClick={() => handleUserClick(user.username || user.userId || user.id)}
                          className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                        >
                          <Avatar src={user.avatarUrl} name={user.fullName || user.username} size="sm" isVerified={Boolean(user.isVerified)} />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-xs text-slate-900 dark:text-slate-100 truncate flex items-center gap-1">
                              <span className={cn('truncate', Boolean(user.isVerified) && 'font-bold text-slate-900 dark:text-white')}>
                                {user.fullName || user.username}
                              </span>
                              {Boolean(user.isVerified) && <VerifiedBadge size="sm" />}
                            </p>
                            <p className="text-micro text-slate-500 truncate">@{user.username}</p>
                          </div>
                        </div>
                      ))
                    )
                  ) : (
                    postSearchResults.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400">
                        Không tìm thấy bài viết nào phù hợp.
                      </div>
                    ) : (
                      postSearchResults.map((post) => (
                        <div
                          key={post.id}
                          onClick={() => handlePostClick(post.id)}
                          className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                        >
                          <div className="p-2 rounded-lg bg-fb-primary/10 text-fb-primary shrink-0 mt-0.5">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-slate-900 dark:text-slate-100 line-clamp-2 leading-relaxed">
                              {post.content}
                            </p>
                            {post.createdAt && (
                              <p className="text-micro text-slate-400 mt-0.5">
                                {formatRelativeTime(post.createdAt)}
                              </p>
                            )}
                          </div>
                        </div>
                      ))
                    )
                  )}

                  {/* View all results button */}
                  <div className="pt-2 mt-2 border-t border-divider-light/60 dark:border-divider-dark">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSearchFocused(false);
                        navigate(`/search?q=${encodeURIComponent(debouncedQuery)}`);
                      }}
                      className="w-full py-1.5 px-2 rounded-lg text-xs font-semibold text-fb-primary hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Xem tất cả kết quả cho "{debouncedQuery}"</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Center: Main Navigation Tabs (chỉ hiển thị khi đã đăng nhập) */}
        {isAuthenticated && (
          <nav className="flex items-center h-full gap-1 sm:gap-2">
            <button
              onClick={() => setActiveTab('feed')}
              title="Bảng tin"
              className={`h-full px-5 sm:px-8 flex items-center justify-center relative transition-colors ${
                activeTab === 'feed'
                  ? 'text-fb-primary border-b-[3px] border-fb-primary font-semibold'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg h-11 my-auto'
              }`}
            >
              <Home className="w-6 h-6" />
            </button>

            <button
              onClick={() => setActiveTab('friends')}
              title="Bạn bè"
              className={`h-full px-5 sm:px-8 flex items-center justify-center relative transition-colors ${
                activeTab === 'friends'
                  ? 'text-fb-primary border-b-[3px] border-fb-primary font-semibold'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg h-11 my-auto'
              }`}
            >
              <div className="relative">
                <Users className="w-6 h-6" />
                {pendingFriendsCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 bg-red-500 text-white text-micro font-bold rounded-full h-4 min-w-[16px] px-1 flex items-center justify-center">
                    {pendingFriendsCount}
                  </span>
                )}
              </div>
            </button>

            {currentUser?.role === 'ROLE_ADMIN' && (
              <button
                onClick={() => navigate('/admin')}
                title="Bảng điều khiển Quản trị viên (Admin)"
                className={`h-full px-5 sm:px-8 flex items-center justify-center relative transition-colors ${
                  location.pathname === '/admin'
                    ? 'text-indigo-600 border-b-[3px] border-indigo-600 font-semibold'
                    : 'text-indigo-600/80 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 rounded-lg h-11 my-auto'
                }`}
              >
                <ShieldCheck className="w-6 h-6" />
              </button>
            )}
          </nav>
        )}

        {/* Right: Actions, Badges & Profile Menu */}
        <div className="flex items-center gap-2">
          {/* Dark / Light Toggle */}
          <button
            onClick={toggleTheme}
            aria-label="Chuyển chế độ sáng tối"
            className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
          </button>

          {/* Chat Messages Button (chỉ hiển thị khi đã đăng nhập) */}
          {isAuthenticated && (
            <div className="relative">
              <button
                onClick={() => setIsChatOpen(!isChatOpen)}
                aria-label="Tin nhắn"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors relative cursor-pointer ${
                  isChatOpen
                    ? 'bg-fb-primary text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <MessageCircle className="w-5 h-5" />
                {unreadChatCount > 0 && !isChatOpen && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white text-micro font-bold rounded-full h-4 min-w-[16px] px-1 flex items-center justify-center">
                    {unreadChatCount}
                  </span>
                )}
              </button>

              <ChatConversationsPopover isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />
            </div>
          )}

          {/* Notifications Button with Dropdown Popover (chỉ hiển thị khi đã đăng nhập) */}
          {isAuthenticated && (
            <div className="relative">
              <button
                onClick={() => setIsNotifOpen(!isNotifOpen)}
                aria-label="Thông báo"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors relative cursor-pointer ${
                  isNotifOpen
                    ? 'bg-fb-primary text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Bell className="w-5 h-5" />
                {unreadNotifCount > 0 && !isNotifOpen && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white text-micro font-bold rounded-full h-4 min-w-[16px] px-1 flex items-center justify-center">
                    {unreadNotifCount}
                  </span>
                )}
              </button>

              <NotificationPopover isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} />
            </div>
          )}

          {/* User Profile / Menu */}
          {isAuthenticated && currentUser ? (
            <div className="relative">
              <button
                onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                className="flex items-center gap-1.5 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Avatar src={currentUser.avatarUrl} name={currentUser.fullName || currentUser.username} size="sm" isOnline isVerified={currentUser.isVerified} />
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 hidden sm:block" />
              </button>

              {isUserMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsUserMenuOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 w-72 rounded-xl bg-surface-light dark:bg-surface-dark shadow-popover border border-divider-light/60 dark:border-divider-dark p-2 z-50 animate-scale-in">
                    {/* User header */}
                    <div
                      onClick={() => {
                        handleUserClick(currentUser.username || currentUser.userId);
                        setIsUserMenuOpen(false);
                      }}
                      className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                    >
                      <Avatar src={currentUser.avatarUrl} name={currentUser.fullName || currentUser.username} size="md" isVerified={currentUser.isVerified} />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate flex items-center gap-1">
                          <span className="truncate">{currentUser.fullName || currentUser.username}</span>
                          {currentUser.isVerified && <VerifiedBadge size="sm" />}
                        </p>
                        <p className="text-xs text-slate-500 truncate">@{currentUser.username}</p>
                      </div>
                    </div>

                    <div className="h-px bg-divider-light/60 dark:bg-divider-dark my-1.5" />

                    {currentUser?.role === 'ROLE_ADMIN' && (
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          navigate('/admin');
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 rounded-lg transition-colors cursor-pointer mb-1"
                      >
                        <span className="flex items-center gap-2.5">
                          <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                          Trang Quản trị Admin
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold">
                          Admin
                        </span>
                      </button>
                    )}

                    {!currentUser.isVerified && (
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setIsVerifiedModalOpen(true);
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-fb-primary hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-lg transition-colors cursor-pointer mb-1"
                      >
                        <span className="flex items-center gap-2.5">
                          <BadgeCheck className="w-4 h-4 fill-fb-primary text-white" />
                          Đăng ký Tích Xanh
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-bold">
                          Mới
                        </span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        handleUserClick(currentUser.username || currentUser.userId);
                        setIsUserMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                    >
                      <UserIcon className="w-4 h-4" />
                      Xem trang cá nhân
                    </button>

                    <button
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        navigate('/change-password');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      Đổi mật khẩu
                    </button>

                    <button
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        navigate('/settings/blocking');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <ShieldAlert className="w-4 h-4" />
                      Quản lý chặn
                    </button>

                    <button
                      onClick={() => {
                        logout();
                        setIsUserMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-lg transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      Đăng xuất
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="px-3.5 py-1.5 rounded-lg bg-fb-primary hover:bg-fb-primary-hover text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="hidden sm:inline-flex px-3.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Đăng ký
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Meta Verified Lifetime Modal */}
      <VerifiedBadgeModal
        isOpen={isVerifiedModalOpen}
        onClose={() => setIsVerifiedModalOpen(false)}
      />
    </header>
  );
};
