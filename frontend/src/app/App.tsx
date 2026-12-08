import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useLocation, useNavigate, Routes, Route, Navigate } from 'react-router-dom';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AppToaster } from '@/components/ui/AppToaster';
import { ShieldCheck, RefreshCw } from 'lucide-react';
import { TopNavbar } from '@/components/layout/TopNavbar';
import { LeftSidebar } from '@/components/layout/LeftSidebar';
import { RightSidebar } from '@/components/layout/RightSidebar';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { GatewayStatusBanner } from '@/components/feedback/GatewayStatusBanner';
import { PostComposer } from '@/features/post/components/PostComposer';
import { PostCard } from '@/features/post/components/PostCard';
import { ChatFloatingBox } from '@/features/chat/components/ChatFloatingBox';
import { PostCardSkeleton } from '@/components/ui/PostCardSkeleton';
import { InfiniteScrollTrigger } from '@/components/ui/InfiniteScrollTrigger';
import { postApi } from '@/features/post/api/postApi';
import { authApi } from '@/features/auth/api/authApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { createNotificationSocket } from '@/lib/stompClient';
import { NotificationResponse, ChatMessage, PostResponse, UserProfile } from '@/types';

// Route-level code splitting (React.lazy) to shrink initial JS bundle
const PostDetailView = lazy(() =>
  import('@/features/post/components/PostDetailView').then((m) => ({ default: m.PostDetailView }))
);
const FriendRequestsList = lazy(() =>
  import('@/features/friendship/components/FriendRequestsList').then((m) => ({ default: m.FriendRequestsList }))
);
const ProfileView = lazy(() =>
  import('@/features/profile/components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const AuthModal = lazy(() =>
  import('@/features/auth/components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const AuthLayout = lazy(() =>
  import('@/features/auth/pages/AuthLayout').then((m) => ({ default: m.AuthLayout }))
);
const LoginPage = lazy(() =>
  import('@/features/auth/pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('@/features/auth/pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const VerifyPage = lazy(() =>
  import('@/features/auth/pages/VerifyPage').then((m) => ({ default: m.VerifyPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('@/features/auth/pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('@/features/auth/pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const ChangePasswordPage = lazy(() =>
  import('@/features/auth/pages/ChangePasswordPage').then((m) => ({ default: m.ChangePasswordPage }))
);
const BlockedUsersPage = lazy(() =>
  import('@/features/friendship/pages/BlockedUsersPage').then((m) => ({ default: m.BlockedUsersPage }))
);
const AdminDashboardPage = lazy(() =>
  import('@/features/admin/pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminLayout = lazy(() =>
  import('@/features/admin/components/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const SearchPage = lazy(() =>
  import('@/features/search/pages/SearchPage').then((m) => ({ default: m.SearchPage }))
);
const PaymentResultPage = lazy(() =>
  import('@/features/payment/pages/PaymentResultPage').then((m) => ({ default: m.PaymentResultPage }))
);

const RouteLoadingFallback: React.FC = () => (
  <div className="w-full py-16 flex items-center justify-center">
    <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark shadow-xs text-xs font-medium text-orbi-muted">
      <span className="w-4 h-4 rounded-full border-2 border-orbi-primary/30 border-t-orbi-primary animate-spin" />
      <span>Đang tải...</span>
    </div>
  </div>
);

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

  // Sync activeTab with current browser URL path (chỉ highlight 'feed' khi đang ở đúng '/')
  let activeTab: 'feed' | 'friends' | 'profile' | 'none' = 'none';
  if (location.pathname === '/') {
    activeTab = 'feed';
  } else if (location.pathname.startsWith('/friends')) {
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
      <div className="min-h-screen bg-main-light dark:bg-main-dark text-orbi-ink dark:text-[#F5F1EB]">
        <AppToaster />
        <Suspense fallback={<RouteLoadingFallback />}>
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
        </Suspense>
      </div>
    );
  }

  // Nếu là Quản trị viên (ROLE_ADMIN): Áp dụng giao diện Admin chuyên biệt, hỗ trợ Chế độ Giám sát Bảng tin, tìm kiếm, xem trang cá nhân và bài viết
  if (isAdmin) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <AdminLayout>
          <Routes>
            {/* Admin Control Center Route */}
            <Route path="/admin" element={<AdminDashboardPage />} />

            {/* Moderator View for Feed */}
            <Route
              path="/"
              element={
                <div className="py-6 px-4 max-w-2xl mx-auto space-y-5">
                  {/* Moderator Notice Banner */}
                  <div className="p-4 rounded-2xl bg-[#D6EFFA]/75 dark:bg-sky-950/40 border border-[#B0DDF0] dark:border-sky-800/60 flex flex-wrap items-center justify-between gap-3 text-xs text-[#003547] dark:text-sky-100 animate-fade-in">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <ShieldCheck className="w-4.5 h-4.5 text-[#003547] dark:text-sky-300 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-display font-bold text-sm text-[#003547] dark:text-sky-100">
                          Chế độ Giám sát (Read-only Monitor)
                        </p>
                        <p className="text-xs text-[#003547]/80 dark:text-sky-200/80 mt-0.5">
                          Đang xem Bảng tin cộng đồng ở chế độ chỉ đọc &amp; kiểm duyệt.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => {
                          refetchFeed();
                          toast.success('Đã làm mới bảng tin');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark text-orbi-ink dark:text-[#F5F1EB] hover:bg-orbi-oat text-xs flex items-center gap-1.5 cursor-pointer font-semibold transition-colors"
                        title="Tải lại bài viết mới nhất"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Làm mới
                      </button>
                      <button
                        onClick={() => navigate('/admin')}
                        className="px-3.5 py-1.5 rounded-full bg-orbi-primary hover:bg-orbi-primary-hover text-white font-semibold shrink-0 cursor-pointer text-xs transition-colors"
                      >
                        Bảng điều khiển
                      </button>
                    </div>
                  </div>

                  {/* News Feed Stream */}
                  <div className="space-y-4">
                    {isFeedLoading ? (
                      <div className="space-y-4">
                        <PostCardSkeleton />
                        <PostCardSkeleton />
                      </div>
                    ) : posts.length === 0 ? (
                      <div className="p-12 text-center bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark text-orbi-muted dark:text-[#9A9086] text-sm shadow-card">
                        Chưa có bài viết nào trên bảng tin.
                      </div>
                    ) : (
                      posts.map((post: PostResponse, idx: number) => (
                        <PostCard
                          key={post.id}
                          post={post}
                          priority={idx === 0}
                          onAuthorClick={handleAuthorClick}
                        />
                      ))
                    )}

                    {/* Auto Infinite Scroll Trigger */}
                    <InfiniteScrollTrigger
                      hasNextPage={hasNextPage}
                      isFetchingNextPage={isFetchingNextPage}
                      onLoadMore={() => fetchNextPage()}
                    />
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

            {/* Change Password View cho Admin */}
            <Route
              path="/change-password"
              element={
                <div className="py-6 px-4 max-w-2xl mx-auto">
                  <ChangePasswordPage />
                </div>
              }
            />

            {/* Mọi route người dùng thường khác đều tự động chuyển hướng về trang Admin */}
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </AdminLayout>
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-main-light dark:bg-main-dark flex flex-col text-orbi-ink dark:text-[#F5F1EB]">
      <AppToaster />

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
      <div className={`flex-1 flex max-w-[1360px] mx-auto w-full px-3 sm:px-5 pb-16 md:pb-8 gap-5 ${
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
        <main className={`flex-1 w-full py-5 space-y-4 min-w-0 ${
          isAuthenticated ? 'max-w-[680px]' : 'max-w-4xl'
        }`}>
          <Suspense fallback={<RouteLoadingFallback />}>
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
                            <PostCardSkeleton />
                            <PostCardSkeleton />
                          </div>
                        ) : posts.length === 0 ? (
                          <div className="p-12 text-center bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark space-y-2 shadow-card">
                            <p className="font-display text-base font-bold text-orbi-ink dark:text-[#F5F1EB]">
                              Chưa có bài viết nào trên bảng tin
                            </p>
                            <p className="text-xs text-orbi-muted dark:text-[#9A9086]">
                              Hãy chia sẻ suy nghĩ đầu tiên của bạn hoặc kết bạn để xem thêm nội dung mới!
                            </p>
                          </div>
                        ) : (
                          posts.map((post: PostResponse, idx: number) => (
                            <PostCard
                              key={post.id}
                              post={post}
                              priority={idx === 0}
                              onAuthorClick={handleAuthorClick}
                            />
                          ))
                        )}

                        {/* Auto Infinite Scroll Trigger */}
                        <InfiniteScrollTrigger
                          hasNextPage={hasNextPage}
                          isFetchingNextPage={isFetchingNextPage}
                          onLoadMore={() => fetchNextPage()}
                        />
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
          </Suspense>
        </main>

        {/* Right Sidebar (chỉ hiển thị khi đã đăng nhập) */}
        {isAuthenticated && <RightSidebar />}
      </div>

      {/* Gateway Connection Health Bar (Footer) */}
      <div className="pb-14 md:pb-0">
        <GatewayStatusBanner />
      </div>

      {/* Mobile Bottom Navigation (chỉ hiển thị khi đã đăng nhập) */}
      {isAuthenticated && (
        <BottomNavigation
          activeTab={activeTab}
          setActiveTab={handleTabChange}
        />
      )}

      {/* Auth Modal (chỉ tải chunk khi thực sự mở) */}
      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
        </Suspense>
      )}

      {/* Realtime 1-1 Chat Floating Box (chỉ hiển thị khi đã đăng nhập) */}
      {isAuthenticated && <ChatFloatingBox />}
    </div>
  );
};
