import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, Routes, Route, Navigate } from 'react-router-dom';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Toaster, toast } from 'sonner';
import { ShieldCheck, RefreshCw } from 'lucide-react';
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
import { ChangePasswordPage } from '@/features/auth/pages/ChangePasswordPage';
import { BlockedUsersPage } from '@/features/friendship/pages/BlockedUsersPage';
import { AdminDashboardPage } from '@/features/admin/pages/AdminDashboardPage';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import { SearchPage } from '@/features/search/pages/SearchPage';
import { PaymentResultPage } from '@/features/payment/pages/PaymentResultPage';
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
  const isAdmin = isAuthenticated && currentUser?.role === 'ROLE_ADMIN';

  // Kiểm tra nếu route hiện tại là một trong các trang Auth chuyên biệt
  const isAuthRoute = [
    '/login',
    '/register',
    '/verify',
    '/forgot-password',
    '/reset-password',
  ].some((path) => location.pathname === path || location.pathname.startsWith(path + '/'));

  // Sync activeTab with current browser URL path
  let activeTab: 'feed' | 'friends' | 'profile' | 'none' = 'feed';
  if (location.pathname.startsWith('/friends')) {
    activeTab = 'friends';
  } else if (location.pathname.startsWith('/profile')) {
    activeTab = 'profile';
  } else if (location.pathname === '/change-password') {
    activeTab = 'none';
  }

  const handleTabChange = (tab: 'feed' | 'friends' | 'profile') => {
    if (tab === 'feed') navigate('/');
    else if (tab === 'friends') navigate('/friends');
    else if (tab === 'profile') {
      navigate(currentUser?.username ? `/profile/${currentUser.username}` : '/profile');
    }
  };

  const handleAuthorClick = (authorSlugOrId: string) => {
    navigate(`/profile/${authorSlugOrId}`);
  };

  // Hydrate current user profile on initial load
  useEffect(() => {
    if (isAuthenticated) {
      authApi
        .getMe()
        .then((profile: UserProfile) => {
          if (profile && profile.isActive === false) {
            logout();
            toast.error('Tài khoản của bạn đã bị khóa do vi phạm chính sách của hệ thống.');
            navigate('/login?locked=true');
            return;
          }
          useAuthStore.getState().setCurrentUser(profile);
        })
        .catch((err: any) => {
          const isLocked =
            err.response?.status === 403 ||
            err.response?.data?.code === 1104 ||
            (typeof err.response?.data?.message === 'string' &&
              err.response.data.message.toLowerCase().includes('khóa'));
          if (isLocked) {
            logout();
            toast.error('Tài khoản của bạn đã bị khóa do vi phạm chính sách của hệ thống.');
            navigate('/login?locked=true');
          } else if (err.response?.status === 401) {
            logout();
          }
        });
    }
  }, [isAuthenticated, logout, navigate]);

  // STOMP WebSocket Connection for Realtime Notifications & Chat (chỉ dành cho người dùng thường)
  useEffect(() => {
    if (!isAuthenticated || !currentUser || isAdmin) return;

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
    refetch: refetchFeed,
  } = useInfiniteQuery({
    queryKey: ['posts', 'feed'],
    queryFn: ({ pageParam }) => postApi.getFeed({ cursor: pageParam, size: 10 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    enabled: (activeTab === 'feed' && isAuthenticated && !isAdmin) || (isAdmin && location.pathname === '/'),
  });

  const posts = feedData?.pages.flatMap((page) => page.content) || [];

  // Nếu chưa đăng nhập và truy cập trang chủ (/), hoặc đang ở các trang Auth chuyên biệt (login, register, forgot, reset, verify)
  const isGuestRoot = !isAuthenticated && location.pathname === '/';
  if (isAuthRoute || isGuestRoot) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <Toaster position="bottom-left" richColors />
        <Routes>
          <Route element={<AuthLayout />}>
            <Route path="/" element={<LoginPage />} />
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

  // Nếu là Quản trị viên (ROLE_ADMIN): Áp dụng giao diện Admin chuyên biệt, hỗ trợ Chế độ Giám sát Bảng tin, tìm kiếm, xem trang cá nhân và bài viết
  if (isAdmin) {
    return (
      <AdminLayout>
        <Routes>
          {/* Admin Control Center Route */}
          <Route path="/admin" element={<AdminDashboardPage />} />

          {/* Moderator View for Feed */}
          <Route
            path="/"
            element={
              <div className="py-6 px-4 max-w-2xl mx-auto space-y-4">
                {/* Moderator Notice Banner */}
                <div className="p-3.5 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 flex items-center justify-between gap-3 text-xs text-indigo-900 dark:text-indigo-200 shadow-xs animate-fade-in">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>
                      <strong>Chế độ Giám sát:</strong> Đang xem Bảng tin cộng đồng (Chỉ đọc & Kiểm duyệt).
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => {
                        refetchFeed();
                        toast.success('Đã làm mới bảng tin');
                      }}
                      className="text-indigo-600 dark:text-indigo-400 hover:underline text-xs flex items-center gap-1 cursor-pointer font-medium"
                      title="Tải lại bài viết mới nhất"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Làm mới
                    </button>
                    <button
                      onClick={() => navigate('/admin')}
                      className="font-bold underline hover:text-indigo-600 dark:hover:text-indigo-300 shrink-0 cursor-pointer text-xs"
                    >
                      Về Bảng điều khiển
                    </button>
                  </div>
                </div>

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
                      Chưa có bài viết nào trên bảng tin.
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
              </div>
            }
          />

          {/* User Profile View (hỗ trợ Admin tra cứu hồ sơ người dùng vi phạm) */}
          <Route
            path="/profile/:usernameOrId"
            element={
              <div className="py-6 px-4 max-w-4xl mx-auto">
                <ProfileView />
              </div>
            }
          />

          {/* Post Detail View (hỗ trợ Admin kiểm tra nội dung bài viết vi phạm) */}
          <Route
            path="/posts/:postId"
            element={
              <div className="py-6 px-4 max-w-2xl mx-auto">
                <PostDetailView />
              </div>
            }
          />

          {/* Search View (hỗ trợ Admin tìm kiếm bài viết, tài khoản) */}
          <Route
            path="/search"
            element={
              <div className="py-6 px-4 max-w-2xl mx-auto">
                <SearchPage />
              </div>
            }
          />

          {/* Mọi route người dùng thường khác đều tự động chuyển hướng về trang Admin */}
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </AdminLayout>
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
        onOpenAuthModal={() => navigate(`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`)}
        onSelectUser={(userId) => {
          navigate(`/profile/${userId}`);
        }}
      />

      {/* Main Container - 3 Column Layout for authenticated, centered for guest public pages */}
      <div className={`flex-1 flex max-w-7xl mx-auto w-full pb-16 md:pb-6 ${
        isAuthenticated ? 'justify-between' : 'justify-center'
      }`}>
        {/* Left Sidebar (chỉ hiển thị khi đã đăng nhập) */}
        {isAuthenticated && (
          <LeftSidebar
            activeTab={activeTab}
            setActiveTab={handleTabChange}
          />
        )}

        {/* Center Content Area */}
        <main className={`flex-1 w-full px-2 sm:px-4 py-4 space-y-4 min-w-0 ${
          isAuthenticated ? 'max-w-[680px]' : 'max-w-4xl'
        }`}>
          <Routes>
            {/* Feed Route */}
            <Route
              path="/"
              element={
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
              }
            />

            {/* Friends Route */}
            <Route
              path="/friends"
              element={
                isAuthenticated ? (
                  <FriendRequestsList />
                ) : (
                  <Navigate to={`/login?redirect=${encodeURIComponent('/friends')}`} replace />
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
                  <Navigate to={`/login?redirect=${encodeURIComponent('/profile')}`} replace />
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

            {/* Change Password Route */}
            <Route
              path="/change-password"
              element={
                isAuthenticated ? (
                  <ChangePasswordPage />
                ) : (
                  <Navigate to={`/login?redirect=${encodeURIComponent('/change-password')}`} replace />
                )
              }
            />

            {/* Blocked Users Settings Route */}
            <Route
              path="/settings/blocking"
              element={
                isAuthenticated ? (
                  <BlockedUsersPage />
                ) : (
                  <Navigate to={`/login?redirect=${encodeURIComponent('/settings/blocking')}`} replace />
                )
              }
            />
            <Route
              path="/blocked"
              element={<Navigate to="/settings/blocking" replace />}
            />

            {/* Admin Route fallback cho người dùng thường */}
            <Route path="/admin" element={<Navigate to="/" replace />} />

            {/* Search Route */}
            <Route path="/search" element={<SearchPage />} />

            {/* Payment VNPay Result Route */}
            <Route
              path="/payment/result"
              element={<PaymentResultPage />}
            />

            {/* Fallback to Feed */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        {/* Right Sidebar (chỉ hiển thị khi đã đăng nhập) */}
        {isAuthenticated && <RightSidebar />}
      </div>

      {/* Mobile Bottom Navigation (chỉ hiển thị khi đã đăng nhập) */}
      {isAuthenticated && (
        <BottomNavigation
          activeTab={activeTab}
          setActiveTab={handleTabChange}
        />
      )}

      {/* Auth Modal (vẫn giữ để dùng khi cần mở modal popup khẩn cấp) */}
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />

      {/* Realtime 1-1 Chat Floating Box (chỉ hiển thị khi đã đăng nhập) */}
      {isAuthenticated && <ChatFloatingBox />}
    </div>
  );
};
