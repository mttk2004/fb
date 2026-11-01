import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, Routes, Route, Navigate } from 'react-router-dom';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Toaster, toast } from 'sonner';
import { TopNavbar } from '@/components/layout/TopNavbar';
import { LeftSidebar } from '@/components/layout/LeftSidebar';
import { RightSidebar } from '@/components/layout/RightSidebar';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { GatewayStatusBanner } from '@/components/feedback/GatewayStatusBanner';
import { PostComposer } from '@/features/post/components/PostComposer';
import { PostCard } from '@/features/post/components/PostCard';
import { PostDetailView } from '@/features/post/components/PostDetailView';
import { FriendRequestsList } from '@/features/friendship/components/FriendRequestsList';
import { ProfileView } from '@/features/profile/components/ProfileView';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { AuthLayout } from '@/features/auth/pages/AuthLayout';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegisterPage } from '@/features/auth/pages/RegisterPage';
import { VerifyPage } from '@/features/auth/pages/VerifyPage';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';
import { ChatFloatingBox } from '@/features/chat/components/ChatFloatingBox';
import { Skeleton } from '@/components/ui/Skeleton';
import { postApi } from '@/features/post/api/postApi';
import { authApi } from '@/features/auth/api/authApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { createNotificationSocket } from '@/lib/stompClient';
import { NotificationResponse, ChatMessage, PostResponse, UserProfile } from '@/types';

export const App: React.FC = () => {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, currentUser, logout } = useAuthStore();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Kiểm tra nếu route hiện tại là một trong các trang Auth chuyên biệt
  const isAuthRoute = [
    '/login',
    '/register',
    '/verify',
    '/forgot-password',
    '/reset-password',
  ].some((path) => location.pathname === path || location.pathname.startsWith(path + '/'));

  // Sync activeTab with current browser URL path
  let activeTab: 'feed' | 'friends' | 'profile' = 'feed';
  if (location.pathname.startsWith('/friends')) {
    activeTab = 'friends';
  } else if (location.pathname.startsWith('/profile')) {
    activeTab = 'profile';
  }

  const handleTabChange = (tab: 'feed' | 'friends' | 'profile') => {
    if (tab === 'feed') navigate('/');
    else if (tab === 'friends') navigate('/friends');
    else if (tab === 'profile') {
      navigate(currentUser?.username ? `/profile/${currentUser.username}` : '/profile');
    }
  };

  const handleAuthorClick = (authorId: string) => {
    navigate(`/profile/${authorId}`);
  };

  // Hydrate current user profile on initial load
  useEffect(() => {
    if (isAuthenticated) {
      authApi
        .getMe()
        .then((profile: UserProfile) => {
          useAuthStore.getState().setCurrentUser(profile);
        })
        .catch((err: any) => {
          if (err.response?.status === 401) {
            logout();
          }
        });
    }
  }, [isAuthenticated, logout]);

  // STOMP WebSocket Connection for Realtime Notifications & Chat
  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;

    const stompClient = createNotificationSocket(
      (notif: NotificationResponse) => {
        toast.info(`${notif.actor?.fullName || notif.actor?.displayName || 'Ai đó'} ${notif.content}`);
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
        queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
      },
      (chatMsg: ChatMessage) => {
        queryClient.invalidateQueries({ queryKey: ['chat', 'messages'] });
        queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
        queryClient.invalidateQueries({ queryKey: ['chat', 'unread-count'] });
      }
    );

    return () => {
      stompClient?.deactivate();
    };
  }, [isAuthenticated, currentUser, queryClient]);

  // Newsfeed Infinite Stream (Keyset Cursor Pagination)
  const {
    data: feedData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: isFeedLoading,
  } = useInfiniteQuery({
    queryKey: ['posts', 'feed'],
    queryFn: ({ pageParam }) => postApi.getFeed({ cursor: pageParam, size: 10 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    enabled: activeTab === 'feed' && isAuthenticated,
  });

  const posts = feedData?.pages.flatMap((page) => page.content) || [];

  // Nếu đang ở các trang Auth chuyên biệt (login, register, forgot, reset, verify)
  if (isAuthRoute) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <Toaster position="bottom-left" richColors />
        <Routes>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify" element={<VerifyPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
          </Route>
        </Routes>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-main-light dark:bg-main-dark flex flex-col text-slate-900 dark:text-slate-100">
      <Toaster position="bottom-left" richColors />

      {/* Gateway Connection Health Bar */}
      <GatewayStatusBanner />

      {/* 56px Sticky Top Navbar */}
      <TopNavbar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        onOpenAuthModal={() => navigate('/login')}
        onSelectUser={(userId) => {
          navigate(`/profile/${userId}`);
        }}
      />

      {/* Main Container - 3 Column Layout */}
      <div className="flex-1 flex max-w-7xl mx-auto w-full justify-between pb-16 md:pb-6">
        {/* Left Sidebar */}
        <LeftSidebar
          activeTab={activeTab}
          setActiveTab={handleTabChange}
        />

        {/* Center Content Area */}
        <main className="flex-1 max-w-[680px] w-full px-2 sm:px-4 py-4 space-y-4 min-w-0">
          <Routes>
            {/* Feed Route */}
            <Route
              path="/"
              element={
                !isAuthenticated ? (
                  <div className="bg-gradient-to-r from-fb-primary/10 via-blue-500/10 to-indigo-500/10 rounded-2xl p-6 sm:p-8 border border-fb-primary/20 text-center space-y-3.5 shadow-card">
                    <div className="w-14 h-14 bg-fb-primary text-white rounded-full flex items-center justify-center font-bold text-3xl mx-auto shadow-md">
                      f
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                      Chào mừng bạn đến với Facebook Mini!
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                      Nền tảng mạng xã hội thu nhỏ xây dựng trên kiến trúc Microservices hiện đại (Spring Boot 3, Kafka, Redis, PostgreSQL, MinIO, Elasticsearch).
                    </p>
                    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                      <button
                        onClick={() => navigate('/login')}
                        className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-fb-primary hover:bg-fb-primary-hover text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                      >
                        Đăng nhập / Đăng ký ngay
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Quick Post Box */}
                    <PostComposer />

                    {/* News Feed Stream */}
                    <div className="space-y-4">
                      {isFeedLoading ? (
                        <div className="space-y-4">
                          {[1, 2].map((i) => (
                            <div
                              key={i}
                              className="bg-surface-light dark:bg-surface-dark rounded-xl p-4 border border-divider-light/60 dark:border-divider-dark space-y-3"
                            >
                              <div className="flex items-center gap-3">
                                <Skeleton className="w-10 h-10 rounded-full" />
                                <div className="space-y-2 flex-1">
                                  <Skeleton className="h-3 w-1/3" />
                                  <Skeleton className="h-2 w-1/5" />
                                </div>
                              </div>
                              <Skeleton className="h-16 w-full" />
                            </div>
                          ))}
                        </div>
                      ) : posts.length === 0 ? (
                        <div className="p-12 text-center bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark text-slate-500 text-sm">
                          Chưa có bài viết nào trên bảng tin. Hãy chia sẻ suy nghĩ đầu tiên của bạn!
                        </div>
                      ) : (
                        posts.map((post: PostResponse) => (
                          <PostCard
                            key={post.id}
                            post={post}
                            onAuthorClick={handleAuthorClick}
                          />
                        ))
                      )}

                      {/* Infinite Scroll Next Page Trigger */}
                      {hasNextPage && (
                        <div className="pt-2 text-center">
                          <button
                            onClick={() => fetchNextPage()}
                            disabled={isFetchingNextPage}
                            className="px-4 py-2 rounded-lg bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            {isFetchingNextPage ? 'Đang tải thêm bài viết...' : 'Xem thêm bài viết cũ hơn'}
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )
              }
            />

            {/* Friends Route */}
            <Route
              path="/friends"
              element={
                isAuthenticated ? (
                  <FriendRequestsList />
                ) : (
                  <div className="p-8 text-center bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark space-y-3">
                    <p className="text-sm font-semibold">Vui lòng đăng nhập để xem danh sách bạn bè</p>
                    <button
                      onClick={() => navigate(`/login?redirect=${encodeURIComponent('/friends')}`)}
                      className="px-4 py-2 rounded-lg bg-fb-primary text-white text-xs font-semibold cursor-pointer"
                    >
                      Đăng nhập
                    </button>
                  </div>
                )
              }
            />

            {/* My Profile Route */}
            <Route
              path="/profile"
              element={
                isAuthenticated ? (
                  <ProfileView />
                ) : (
                  <div className="p-8 text-center bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark space-y-3">
                    <p className="text-sm font-semibold">Vui lòng đăng nhập để xem trang cá nhân</p>
                    <button
                      onClick={() => navigate(`/login?redirect=${encodeURIComponent('/profile')}`)}
                      className="px-4 py-2 rounded-lg bg-fb-primary text-white text-xs font-semibold cursor-pointer"
                    >
                      Đăng nhập
                    </button>
                  </div>
                )
              }
            />

            {/* User Profile Route by Username or UserID */}
            <Route
              path="/profile/:usernameOrId"
              element={<ProfileView />}
            />

            {/* Post Detail Route */}
            <Route
              path="/posts/:postId"
              element={<PostDetailView />}
            />

            {/* Fallback to Feed */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        {/* Right Sidebar */}
        <RightSidebar />
      </div>

      {/* Mobile Bottom Navigation */}
      <BottomNavigation
        activeTab={activeTab}
        setActiveTab={handleTabChange}
      />

      {/* Auth Modal (vẫn giữ để dùng khi cần mở modal popup khẩn cấp) */}
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />

      {/* Realtime 1-1 Chat Floating Box */}
      <ChatFloatingBox />
    </div>
  );
};
