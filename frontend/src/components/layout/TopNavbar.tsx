import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import * as m from 'motion/react-m';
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
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { OrbiLogo } from '@/components/ui/OrbiLogo';
const VerifiedBadgeModal = lazy(() =>
  import('@/features/payment/components/VerifiedBadgeModal').then((m) => ({ default: m.VerifiedBadgeModal }))
);
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { useThemeStore } from '@/features/theme/useThemeStore';
import { NotificationPopover } from '@/features/notification/components/NotificationPopover';
import { notificationApi } from '@/features/notification/api/notificationApi';
import { ChatConversationsPopover } from '@/features/chat/components/ChatConversationsPopover';
import { chatApi } from '@/features/chat/api/chatApi';
import { friendApi } from '@/features/friendship/api/friendApi';
import { authApi } from '@/features/auth/api/authApi';
import { searchApi, UserSearchResult } from '@/features/search/api/searchApi';
import { formatRelativeTime, formatFullDateTime, cn } from '@/lib/utils';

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
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isUserMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsUserMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isUserMenuOpen]);

  const handleLogout = async () => {
    setIsUserMenuOpen(false);
    const refreshToken = useAuthStore.getState().refreshToken;
    await authApi.logout(refreshToken);
    logout();
    navigate('/login');
  };

  // Search state
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [searchTab, setSearchTab] = useState<'users' | 'posts'>('users');

  // Phím tắt toàn cục Ctrl+K / Cmd+K để mở nhanh thanh tìm kiếm
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchFocused(true);
      } else if (e.key === 'Escape' && isSearchFocused) {
        searchInputRef.current?.blur();
        setIsSearchFocused(false);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isSearchFocused]);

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

  // Badge 1: Unread notifications count (STOMP realtime handles instant updates; polling is fallback)
  const { data: unreadNotifCount = 0 } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationApi.getUnreadCount(),
    enabled: isAuthenticated,
    staleTime: 30_000,
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
  });

  // Badge 1b: Unread chat messages count
  const { data: unreadChatCount = 0 } = useQuery({
    queryKey: ['chat', 'unread-count'],
    queryFn: () => chatApi.getUnreadCount(),
    enabled: isAuthenticated,
    staleTime: 20_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  // Badge 2: Pending friend requests count
  const { data: pendingFriendsCount = 0 } = useQuery({
    queryKey: ['friends', 'pending-count'],
    queryFn: () => friendApi.getPendingCount(),
    enabled: isAuthenticated,
    staleTime: 30_000,
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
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
    <header className="sticky top-0 z-40 h-14 bg-surface-light dark:bg-surface-dark border-b border-divider-light dark:border-divider-dark px-4">
      <div className="max-w-[1360px] mx-auto h-full flex items-center justify-between gap-4">
        {/* Left: Brand Logo & Search */}
        <div className="flex items-center gap-4 lg:gap-6 flex-1 max-w-md min-w-0">
          <div
            onClick={() => setActiveTab('feed')}
            className="flex items-center cursor-pointer select-none shrink-0 group"
          >
            <OrbiLogo size="sm" />
          </div>

          <div className="relative hidden md:block flex-1 max-w-xs">
            <Search className="w-4 h-4 text-orbi-muted dark:text-[#9A9086] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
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
              className="w-full h-9 pl-9 pr-14 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark text-xs text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/75 dark:placeholder-[#9A9086] border border-divider-light dark:border-divider-dark focus:outline-hidden focus:ring-2 focus:ring-orbi-primary/30 focus:border-orbi-primary/50 transition-all"
            />
            {searchQuery ? (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-orbi-muted hover:text-orbi-ink dark:hover:text-[#F5F1EB]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 hidden lg:inline-flex items-center gap-0.5 rounded-md border border-divider-light dark:border-divider-dark bg-surface-light dark:bg-surface-dark px-1.5 py-0.5 text-[10px] font-mono font-medium text-orbi-muted dark:text-[#B5ABA1]">
                Ctrl K
              </kbd>
            )}

            {/* Live Search Results Dropdown */}
            {isSearchFocused && debouncedQuery && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsSearchFocused(false)}
                />
                <div className="absolute left-0 top-full mt-2 w-[min(92vw,22.5rem)] sm:w-96 bg-surface-light dark:bg-surface-dark rounded-2xl shadow-popover border border-divider-light dark:border-divider-dark p-2.5 z-50 max-h-96 overflow-y-auto animate-scale-in">
                  {/* Search tab switcher */}
                  <div className="flex items-center gap-1 p-1 bg-orbi-oat dark:bg-orbi-oat-dark rounded-full mb-2 border border-divider-light/60 dark:border-divider-dark">
                    <button
                      type="button"
                      onClick={() => setSearchTab('users')}
                      className={`flex-1 py-1 text-xs font-semibold rounded-full transition-colors ${
                        searchTab === 'users'
                          ? 'bg-surface-light dark:bg-surface-dark text-orbi-primary shadow-xs'
                          : 'text-orbi-muted dark:text-[#B5ABA1]'
                      }`}
                    >
                      Mọi người ({uniqueSearchResults.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchTab('posts')}
                      className={`flex-1 py-1 text-xs font-semibold rounded-full transition-colors ${
                        searchTab === 'posts'
                          ? 'bg-surface-light dark:bg-surface-dark text-orbi-primary shadow-xs'
                          : 'text-orbi-muted dark:text-[#B5ABA1]'
                      }`}
                    >
                      Bài viết ({postSearchResults.length})
                    </button>
                  </div>

                  {searchTab === 'users' ? (
                    uniqueSearchResults.length === 0 ? (
                      <div className="p-4 text-center text-xs text-orbi-muted dark:text-[#9A9086]">
                        Không tìm thấy người dùng nào phù hợp.
                      </div>
                    ) : (
                      uniqueSearchResults.map((user: UserSearchResult) => (
                        <div
                          key={user.id || user.userId}
                          onClick={() => handleUserClick(user.username || user.userId || user.id)}
                          className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark cursor-pointer transition-colors"
                        >
                          <Avatar src={user.avatarUrl} name={user.fullName || user.username} size="sm" isVerified={Boolean(user.isVerified)} />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-xs text-orbi-ink dark:text-[#F5F1EB] truncate flex items-center gap-1">
                              <span className={cn('truncate', Boolean(user.isVerified) && 'font-bold')}>
                                {user.fullName || user.username}
                              </span>
                              {Boolean(user.isVerified) && <VerifiedBadge size="sm" />}
                            </p>
                            <p className="text-micro text-orbi-muted dark:text-[#9A9086] truncate">@{user.username}</p>
                          </div>
                        </div>
                      ))
                    )
                  ) : (
                    postSearchResults.length === 0 ? (
                      <div className="p-4 text-center text-xs text-orbi-muted dark:text-[#9A9086]">
                        Không tìm thấy bài viết nào phù hợp.
                      </div>
                    ) : (
                      postSearchResults.map((post) => (
                        <div
                          key={post.id}
                          onClick={() => handlePostClick(post.id)}
                          className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark cursor-pointer transition-colors"
                        >
                          <div className="p-2 rounded-xl bg-orbi-primary/10 text-orbi-primary shrink-0 mt-0.5">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-orbi-ink dark:text-[#F5F1EB] line-clamp-2 leading-relaxed">
                              {post.content}
                            </p>
                            {post.createdAt && (
                              <p
                                title={formatFullDateTime(post.createdAt)}
                                className="text-micro text-orbi-muted dark:text-[#9A9086] mt-0.5"
                              >
                                {formatRelativeTime(post.createdAt)}
                              </p>
                            )}
                          </div>
                        </div>
                      ))
                    )
                  )}

                  {/* View all results button */}
                  <div className="pt-2 mt-2 border-t border-divider-light/80 dark:border-divider-dark">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSearchFocused(false);
                        navigate(`/search?q=${encodeURIComponent(debouncedQuery)}`);
                      }}
                      className="w-full py-1.5 px-3 rounded-full text-xs font-semibold text-orbi-primary hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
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

        {/* Center: Pill Segmented Main Navigation Tabs (chỉ hiển thị khi đã đăng nhập) */}
        {isAuthenticated && (
          <nav className="hidden sm:flex items-center gap-1 p-1 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark">
            <button
              onClick={() => setActiveTab('feed')}
              title="Bảng tin"
              className={`relative px-4 py-1.5 rounded-full flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'feed'
                  ? 'text-orbi-primary'
                  : 'text-orbi-muted dark:text-[#B5ABA1] hover:text-orbi-ink dark:hover:text-[#F5F1EB]'
              }`}
            >
              {activeTab === 'feed' && (
                <m.span
                  layoutId="top-nav-active-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-surface-light dark:bg-surface-dark border border-divider-light/70 dark:border-divider-dark shadow-xs"
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <Home className="w-4 h-4" />
                <span>Bảng tin</span>
              </span>
            </button>

            <button
              onClick={() => setActiveTab('friends')}
              title="Bạn bè"
              className={`relative px-4 py-1.5 rounded-full flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'friends'
                  ? 'text-orbi-primary'
                  : 'text-orbi-muted dark:text-[#B5ABA1] hover:text-orbi-ink dark:hover:text-[#F5F1EB]'
              }`}
            >
              {activeTab === 'friends' && (
                <m.span
                  layoutId="top-nav-active-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-surface-light dark:bg-surface-dark border border-divider-light/70 dark:border-divider-dark shadow-xs"
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <Users className="w-4 h-4" />
                <span>Bạn bè</span>
                {pendingFriendsCount > 0 && (
                  <span className="bg-orbi-primary text-white text-[11px] font-semibold rounded-full h-5 min-w-[20px] px-1.5 flex items-center justify-center">
                    {pendingFriendsCount}
                  </span>
                )}
              </span>
            </button>
          </nav>
        )}

        {/* Right: Actions, Badges & Profile Menu */}
        <div className="flex items-center gap-2">
          {/* Chat Messages Button (chỉ hiển thị khi đã đăng nhập) */}
          {isAuthenticated && (
            <div className="relative">
              <button
                onClick={() => setIsChatOpen(!isChatOpen)}
                aria-label="Tin nhắn"
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors relative cursor-pointer ${
                  isChatOpen
                    ? 'bg-orbi-primary text-white'
                    : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
                }`}
              >
                <MessageCircle className="w-4.5 h-4.5" />
                {unreadChatCount > 0 && !isChatOpen && (
                  <span className="absolute -top-1 -right-1 bg-orbi-primary text-white text-[10px] font-semibold rounded-full h-4.5 min-w-[18px] px-1 flex items-center justify-center ring-2 ring-surface-light dark:ring-surface-dark">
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
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors relative cursor-pointer ${
                  isNotifOpen
                    ? 'bg-orbi-primary text-white'
                    : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
                }`}
              >
                <Bell className="w-4.5 h-4.5" />
                {unreadNotifCount > 0 && !isNotifOpen && (
                  <span className="absolute -top-1 -right-1 bg-orbi-primary text-white text-[10px] font-semibold rounded-full h-4.5 min-w-[18px] px-1 flex items-center justify-center ring-2 ring-surface-light dark:ring-surface-dark">
                    {unreadNotifCount}
                  </span>
                )}
              </button>

              <NotificationPopover isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} />
            </div>
          )}

          {/* Dark / Light Toggle */}
          <button
            onClick={toggleTheme}
            aria-label="Chuyển chế độ sáng tối"
            className="w-9 h-9 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover flex items-center justify-center transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4.5 h-4.5 text-amber-400" /> : <Moon className="w-4.5 h-4.5" />}
          </button>

          {/* User Profile / Menu */}
          {isAuthenticated && currentUser ? (
            <div ref={userMenuRef} className="relative">
              <button
                onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover transition-colors cursor-pointer"
              >
                <Avatar src={currentUser.avatarUrl} name={currentUser.fullName || currentUser.username} size="xs" isOnline isVerified={currentUser.isVerified} />
                <span className="text-xs font-semibold text-orbi-ink dark:text-[#F5F1EB] max-w-[96px] truncate hidden sm:inline">
                  {(currentUser.fullName || currentUser.username).split(' ').slice(-1)[0]}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-orbi-muted dark:text-[#B5ABA1] hidden sm:block" />
              </button>

              {isUserMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsUserMenuOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 w-72 rounded-2xl bg-surface-light dark:bg-surface-dark shadow-popover border border-divider-light dark:border-divider-dark p-2 z-50 animate-scale-in">
                    {/* User header */}
                    <div
                      onClick={() => {
                        handleUserClick(currentUser.username || currentUser.userId);
                        setIsUserMenuOpen(false);
                      }}
                      className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark cursor-pointer transition-colors"
                    >
                      <Avatar src={currentUser.avatarUrl} name={currentUser.fullName || currentUser.username} size="md" isVerified={currentUser.isVerified} />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-orbi-ink dark:text-[#F5F1EB] truncate flex items-center gap-1">
                          <span className="truncate">{currentUser.fullName || currentUser.username}</span>
                          {currentUser.isVerified && <VerifiedBadge size="sm" />}
                        </p>
                        <p className="text-xs text-orbi-muted dark:text-[#9A9086] truncate">@{currentUser.username}</p>
                      </div>
                    </div>

                    <div className="h-px bg-divider-light/80 dark:bg-divider-dark my-1.5" />

                    {!currentUser.isVerified && (
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setIsVerifiedModalOpen(true);
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-[#1E4634] dark:text-[#A9D7BE] bg-[#D8EDE1]/60 dark:bg-[#1F372B]/50 hover:bg-[#D8EDE1] dark:hover:bg-[#1F372B] rounded-xl transition-colors cursor-pointer mb-1"
                      >
                        <span className="flex items-center gap-2.5">
                          <BadgeCheck className="w-4 h-4 fill-[#3C6753] text-white" />
                          Đăng ký Tích Xanh
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-surface-light dark:bg-surface-dark text-[#3C6753] dark:text-[#A9D7BE] font-bold">
                          Mới
                        </span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        handleUserClick(currentUser.username || currentUser.userId);
                        setIsUserMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-orbi-ink dark:text-[#E7E3D9] hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark rounded-xl transition-colors"
                    >
                      <UserIcon className="w-4 h-4 text-orbi-muted dark:text-[#9A9086]" />
                      Xem trang cá nhân
                    </button>

                    <button
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        navigate('/change-password');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-orbi-ink dark:text-[#E7E3D9] hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark rounded-xl transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4 text-orbi-muted dark:text-[#9A9086]" />
                      Đổi mật khẩu
                    </button>

                    <button
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        navigate('/settings/blocking');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-orbi-ink dark:text-[#E7E3D9] hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark rounded-xl transition-colors cursor-pointer"
                    >
                      <ShieldAlert className="w-4 h-4 text-orbi-muted dark:text-[#9A9086]" />
                      Quản lý chặn
                    </button>

                    <div className="h-px bg-divider-light/80 dark:bg-divider-dark my-1.5" />

                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#93000A] dark:text-rose-300 hover:bg-[#FFDAD6]/60 dark:hover:bg-rose-950/30 rounded-xl transition-colors cursor-pointer"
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
                className="px-4 py-1.5 rounded-full bg-orbi-primary hover:bg-orbi-primary-hover text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="hidden sm:inline-flex px-4 py-1.5 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#F5F1EB] text-xs font-semibold transition-colors cursor-pointer"
              >
                Đăng ký
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Verified Badge Lifetime Modal (lazy-loaded on demand) */}
      {isVerifiedModalOpen && (
        <Suspense fallback={null}>
          <VerifiedBadgeModal
            isOpen={isVerifiedModalOpen}
            onClose={() => setIsVerifiedModalOpen(false)}
          />
        </Suspense>
      )}
    </header>
  );
};
