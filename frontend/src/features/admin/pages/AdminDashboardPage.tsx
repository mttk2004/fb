import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  FileText,
  CreditCard,
  Lock,
  Unlock,
  Trash2,
  TrendingUp,
  AlertTriangle,
  Search,
  ExternalLink,
  Eye,
  CheckCircle2,
  XCircle,
  Clock,
  MessageSquare,
  X,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { adminApi } from '../api/adminApi';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { AdminPaymentOrder, AdminUserItem, CommentResponse, PostResponse } from '@/types';
import { toast } from 'sonner';
import { UserDetailDrawer } from '../components/UserDetailDrawer';
import { PostModerationDrawer } from '../components/PostModerationDrawer';
import { WarningDialog } from '../components/WarningDialog';

type ActiveTab = 'overview' | 'users' | 'posts' | 'payments';

export const AdminDashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { currentUser } = useAuthStore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [userPage, setUserPage] = useState(0);
  const [postPage, setPostPage] = useState(0);
  const [paymentPage, setPaymentPage] = useState(0);
  const [userSearch, setUserSearch] = useState('');

  // Drawers and Dialogs state (No nested modals!)
  const [selectedUserForDetails, setSelectedUserForDetails] = useState<AdminUserItem | null>(null);
  const [selectedPostForComments, setSelectedPostForComments] = useState<PostResponse | null>(null);
  const [tableWarningTarget, setTableWarningTarget] = useState<{
    userId: string;
    username: string;
    fullName: string;
  } | null>(null);

  // Inline 2-step confirmation states for tables
  const [confirmingLockUserId, setConfirmingLockUserId] = useState<string | null>(null);
  const [confirmingDeletePostId, setConfirmingDeletePostId] = useState<string | null>(null);

  // 1. Query KPI Stats
  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => adminApi.getStats(),
  });

  // 2. Query Users
  const { data: usersData, isLoading: usersLoading } = useQuery({
    queryKey: ['admin', 'users', userPage],
    queryFn: () => adminApi.getUsers(userPage, 10),
  });

  // 3. Query Posts
  const { data: postsData, isLoading: postsLoading } = useQuery({
    queryKey: ['admin', 'posts', postPage],
    queryFn: () => adminApi.getPosts(postPage, 10),
  });

  // 4. Query Payments
  const { data: paymentsData, isLoading: paymentsLoading } = useQuery({
    queryKey: ['admin', 'payments', paymentPage],
    queryFn: () => adminApi.getPayments(paymentPage, 10),
    enabled: activeTab === 'payments',
  });

  // 5. Query Comments for Selected Post Drawer
  const {
    data: postCommentsData,
    isLoading: postCommentsLoading,
    refetch: refetchPostComments,
  } = useQuery({
    queryKey: ['admin', 'comments', selectedPostForComments?.id],
    queryFn: () => adminApi.getPostComments(selectedPostForComments!.id),
    enabled: !!selectedPostForComments,
  });

  const commentsList: CommentResponse[] = Array.isArray(postCommentsData)
    ? postCommentsData
    : ((postCommentsData as any)?.content || []);

  // Mutation: Khóa / Mở khóa tài khoản
  const statusMutation = useMutation({
    mutationFn: ({ userId, active }: { userId: string; active: boolean }) =>
      adminApi.updateUserStatus(userId, active),
    onSuccess: (_, { active, userId }) => {
      toast.success(active ? 'Đã mở khóa tài khoản thành công' : 'Đã khóa tài khoản người dùng thành công');
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
      setConfirmingLockUserId(null);
      if (selectedUserForDetails && selectedUserForDetails.userId === userId) {
        setSelectedUserForDetails({ ...selectedUserForDetails, isActive: active });
      }
    },
    onError: () => {
      toast.error('Có lỗi xảy ra khi cập nhật trạng thái người dùng');
      setConfirmingLockUserId(null);
    },
  });

  // Mutation: Gửi cảnh báo người dùng (dùng chung cho cả Drawer lẫn Dialog)
  const warnUserMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      adminApi.warnUser(userId, reason),
    onSuccess: () => {
      toast.success('Đã gửi thông báo cảnh báo thành công tới người dùng');
      setTableWarningTarget(null);
    },
    onError: () => {
      toast.error('Không thể gửi cảnh báo. Vui lòng thử lại sau.');
    },
  });

  // Mutation: Xóa bài viết bởi Admin
  const deletePostMutation = useMutation({
    mutationFn: (postId: string) => adminApi.deletePost(postId),
    onSuccess: () => {
      toast.success('Đã xóa bài viết vi phạm thành công');
      queryClient.invalidateQueries({ queryKey: ['admin', 'posts'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      setConfirmingDeletePostId(null);
      if (selectedPostForComments) {
        setSelectedPostForComments(null);
      }
    },
    onError: () => {
      toast.error('Không thể xóa bài viết. Vui lòng thử lại sau.');
      setConfirmingDeletePostId(null);
    },
  });

  // Mutation: Xóa bình luận bởi Admin
  const deleteCommentMutation = useMutation({
    mutationFn: ({ postId, commentId }: { postId: string; commentId: string }) =>
      adminApi.deleteComment(postId, commentId),
    onSuccess: () => {
      toast.success('Đã xóa bình luận vi phạm');
      refetchPostComments();
      queryClient.invalidateQueries({ queryKey: ['admin', 'posts'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
    onError: () => {
      toast.error('Không thể xóa bình luận. Vui lòng thử lại.');
    },
  });

  const formatVnd = (amount: number) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);
  };

  const filteredUsers = (usersData?.content || []).filter((u) => {
    if (!userSearch.trim()) return true;
    const q = userSearch.toLowerCase();
    return (
      (u.fullName && u.fullName.toLowerCase().includes(q)) ||
      (u.username && u.username.toLowerCase().includes(q)) ||
      u.userId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-main-light dark:bg-main-dark py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1360px] mx-auto space-y-6">
        {/* Header */}
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-orbi-ink dark:text-[#F5F1EB]">
            Kiểm duyệt &amp; Phân tích
          </h1>
          <p className="text-xs sm:text-sm text-orbi-muted dark:text-[#B5ABA1]">
            Giám sát sức khỏe hệ thống, trạng thái tài khoản, kiểm duyệt bài viết và giao dịch VNPay.
          </p>
        </div>

        {/* Pill Tab Navigation Bar */}
        <div className="flex items-center gap-2 pb-3 border-b border-divider-light dark:border-divider-dark overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-orbi-primary text-white shadow-xs'
                : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Tổng quan
          </button>

          <button
            onClick={() => setActiveTab('users')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'users'
                ? 'bg-orbi-primary text-white shadow-xs'
                : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Người dùng
            <span className="font-mono text-[11px] opacity-85">
              {usersData?.totalElements ?? '...'}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('posts')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'posts'
                ? 'bg-orbi-primary text-white shadow-xs'
                : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Kiểm duyệt bài viết
            <span className="font-mono text-[11px] opacity-85">
              {postsData?.totalElements ?? '...'}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('payments')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'payments'
                ? 'bg-orbi-primary text-white shadow-xs'
                : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            Lịch sử VIP
            <span className="font-mono text-[11px] opacity-85">
              {stats?.totalVipOrders ?? '...'}
            </span>
          </button>
        </div>

        {/* ================= TAB 1: TỔNG QUAN HỆ THỐNG ================= */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Thẻ 1: Tổng người dùng */}
              <div
                onClick={() => setActiveTab('users')}
                className="bg-surface-light dark:bg-surface-dark p-5 rounded-2xl border border-divider-light dark:border-divider-dark shadow-card hover:border-orbi-primary/50 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-orbi-muted dark:text-[#9A9086]">
                    Tổng người dùng
                  </span>
                  <div className="w-9 h-9 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <div className="font-display text-2xl sm:text-3xl font-bold text-orbi-ink dark:text-[#F5F1EB] mt-3">
                  {statsLoading ? '...' : (stats?.totalUsers ?? 0).toLocaleString()}
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-divider-light/60 dark:border-divider-dark text-[11px]">
                  <span className="text-[#3C6753] dark:text-[#6EC299] font-medium">Quản lý tài khoản</span>
                  <span className="text-orbi-primary font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Xem danh sách <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>

              {/* Thẻ 2: Tổng bài viết */}
              <div
                onClick={() => setActiveTab('posts')}
                className="bg-surface-light dark:bg-surface-dark p-5 rounded-2xl border border-divider-light dark:border-divider-dark shadow-card hover:border-orbi-primary/50 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-orbi-muted dark:text-[#9A9086]">
                    Tổng bài viết
                  </span>
                  <div className="w-9 h-9 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#1E4634] dark:text-[#A9D7BE] flex items-center justify-center group-hover:scale-105 transition-transform">
                    <FileText className="w-4 h-4" />
                  </div>
                </div>
                <div className="font-display text-2xl sm:text-3xl font-bold text-orbi-ink dark:text-[#F5F1EB] mt-3">
                  {statsLoading ? '...' : (stats?.totalPosts ?? 0).toLocaleString()}
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-divider-light/60 dark:border-divider-dark text-[11px]">
                  <span className="text-[#3C6753] dark:text-[#6EC299] font-medium">Kiểm duyệt nội dung</span>
                  <span className="text-orbi-primary font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Kiểm duyệt <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>

              {/* Thẻ 3: Đơn hàng VIP */}
              <div
                onClick={() => setActiveTab('payments')}
                className="bg-surface-light dark:bg-surface-dark p-5 rounded-2xl border border-divider-light dark:border-divider-dark shadow-card hover:border-orbi-primary/50 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-orbi-muted dark:text-[#9A9086]">
                    Giao dịch tích xanh
                  </span>
                  <div className="w-9 h-9 rounded-full bg-[#D6EFFA] dark:bg-sky-950/60 text-[#003547] dark:text-sky-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <CreditCard className="w-4 h-4" />
                  </div>
                </div>
                <div className="font-display text-2xl sm:text-3xl font-bold text-orbi-ink dark:text-[#F5F1EB] mt-3">
                  {statsLoading ? '...' : (stats?.totalVipOrders ?? 0).toLocaleString()}
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-divider-light/60 dark:border-divider-dark text-[11px]">
                  <span className="text-orbi-muted dark:text-[#9A9086]">Verified trọn đời</span>
                  <span className="text-orbi-primary font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Lịch sử <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>

              {/* Thẻ 4: Doanh thu VNPay */}
              <div
                onClick={() => setActiveTab('payments')}
                className="bg-surface-light dark:bg-surface-dark p-5 rounded-2xl border border-divider-light dark:border-divider-dark shadow-card hover:border-orbi-primary/50 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-orbi-muted dark:text-[#9A9086]">
                    Doanh thu VNPay
                  </span>
                  <div className="w-9 h-9 rounded-full bg-orbi-primary/12 text-orbi-primary flex items-center justify-center group-hover:scale-105 transition-transform">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                </div>
                <div className="font-display text-2xl font-bold text-orbi-primary mt-3 truncate">
                  {statsLoading ? '...' : formatVnd(stats?.totalRevenue ?? 0)}
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-divider-light/60 dark:border-divider-dark text-[11px]">
                  <span className="text-[#3C6753] dark:text-[#6EC299] font-medium">50,000 VND / trọn đời</span>
                  <span className="text-orbi-primary font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Chi tiết <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Status Strip */}
            <div className="bg-surface-light dark:bg-surface-dark p-6 rounded-2xl border border-divider-light dark:border-divider-dark shadow-card space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB]">
                    Trạng thái Hệ thống &amp; Hạ tầng Microservices
                  </h3>
                  <p className="text-xs text-orbi-muted dark:text-[#9A9086] mt-0.5">
                    Hệ sinh thái dịch vụ phân tán kết nối qua Kafka Message Broker &amp; Redis In-Memory Cache
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#D8EDE1] text-[#1E4634] dark:bg-[#1F372B] dark:text-[#A9D7BE]">
                  <span className="w-2 h-2 rounded-full bg-[#3C6753] animate-pulse" />
                  Hạ tầng hoạt động bình thường
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
                {[
                  { name: 'API Gateway', port: '8080', status: 'Sẵn sàng' },
                  { name: 'Auth Service', port: '8081', status: 'Sẵn sàng' },
                  { name: 'User Service', port: '8082', status: 'Sẵn sàng' },
                  { name: 'Post Service', port: '8084', status: 'Sẵn sàng' },
                  { name: 'Friendship Service', port: '8083', status: 'Sẵn sàng' },
                  { name: 'Notification Service', port: '8086', status: 'Sẵn sàng' },
                  { name: 'Kafka Broker', port: '9092', status: 'Đang kết nối' },
                  { name: 'Redis Cache', port: '6379', status: 'Đang kết nối' },
                ].map((s) => (
                  <div
                    key={s.name}
                    className="p-3.5 rounded-2xl bg-main-light dark:bg-orbi-oat-dark/70 border border-divider-light/80 dark:border-divider-dark flex items-center justify-between"
                  >
                    <div>
                      <div className="font-semibold text-orbi-ink dark:text-[#F5F1EB]">{s.name}</div>
                      <div className="text-[10px] text-orbi-muted dark:text-[#9A9086] font-mono">Port :{s.port}</div>
                    </div>
                    <span className="w-2 h-2 rounded-full bg-[#3C6753] dark:bg-[#6EC299]" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: QUẢN LÝ NGƯỜI DÙNG ================= */}
        {activeTab === 'users' && (
          <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark shadow-card overflow-hidden">
            {/* Table Header & Search */}
            <div className="p-5 border-b border-divider-light dark:border-divider-dark flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-orbi-ink dark:text-[#F5F1EB]">
                  Danh sách Người dùng ({usersData?.totalElements ?? 0})
                </h3>
                <p className="text-xs text-orbi-muted dark:text-[#9A9086] mt-0.5">
                  Quản lý quyền hạn, xem chi tiết hồ sơ và khóa/mở khóa tài khoản theo thời gian thực.
                </p>
              </div>

              {/* Search bar with instant clear */}
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-orbi-muted" />
                <input
                  type="text"
                  placeholder="Tìm tên, @username hoặc ID..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-full border border-divider-light dark:border-divider-dark bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] placeholder:text-orbi-muted/70 focus:outline-none focus:ring-2 focus:ring-orbi-primary/25 transition-colors"
                />
                {userSearch && (
                  <button
                    onClick={() => setUserSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-orbi-muted hover:text-orbi-ink p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Users Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-orbi-oat dark:bg-orbi-oat-dark border-b border-divider-light dark:border-divider-dark text-xs font-semibold text-orbi-muted dark:text-[#B5ABA1]">
                  <tr>
                    <th className="px-6 py-3">Người dùng</th>
                    <th className="px-6 py-3">Username</th>
                    <th className="px-6 py-3">Vai trò</th>
                    <th className="px-6 py-3">Trạng thái</th>
                    <th className="px-6 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider-light/70 dark:divide-divider-dark">
                  {usersLoading ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-xs text-orbi-muted">
                        Đang tải danh sách người dùng...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-xs text-orbi-muted">
                        Không tìm thấy người dùng nào phù hợp với tìm kiếm
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isMe = currentUser?.userId === u.userId;
                      const isAdmin = u.role === 'ROLE_ADMIN';
                      const isActive = u.isActive ?? true;
                      const isConfirmingLock = confirmingLockUserId === u.userId;

                      return (
                        <tr
                          key={u.id || u.userId}
                          className="hover:bg-orbi-oat/40 dark:hover:bg-orbi-oat-dark/40 transition-colors"
                        >
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <Avatar
                                src={u.avatarUrl || undefined}
                                name={u.fullName}
                                size="sm"
                                isVerified={u.isVerified}
                                className="shrink-0"
                              />
                              <div>
                                <div className="font-semibold text-orbi-ink dark:text-[#F5F1EB] flex items-center gap-1.5 text-xs">
                                  {u.fullName || 'Người dùng'}
                                  {u.isVerified && <VerifiedBadge size="sm" />}
                                  {isMe && (
                                    <span className="text-[10px] px-2 py-0.5 bg-orbi-primary/12 text-orbi-primary rounded-full font-semibold">
                                      Bạn
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-orbi-muted font-mono">
                                  ID: {u.userId.slice(0, 8)}...
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-6 py-3.5 whitespace-nowrap text-xs text-orbi-muted dark:text-[#B5ABA1] font-medium">
                            @{u.username || 'unknown'}
                          </td>

                          <td className="px-6 py-3.5 whitespace-nowrap">
                            {isAdmin ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#D8EDE1] text-[#1E4634] dark:bg-[#1F372B] dark:text-[#A9D7BE]">
                                Quản trị viên
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-orbi-oat text-orbi-muted dark:bg-orbi-oat-dark dark:text-[#B5ABA1]">
                                Người dùng
                              </span>
                            )}
                          </td>

                          <td className="px-6 py-3.5 whitespace-nowrap">
                            {isActive ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#D8EDE1] text-[#1E4634] dark:bg-[#1F372B] dark:text-[#A9D7BE]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#3C6753] dark:bg-[#6EC299]" />
                                Hoạt động
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FFDAD6] text-[#93000A] dark:bg-rose-950/60 dark:text-rose-300">
                                <Lock className="w-3 h-3" />
                                Đã bị khóa
                              </span>
                            )}
                          </td>

                          <td className="px-6 py-3.5 whitespace-nowrap text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Nút Xem thông tin -> Mở Slide-over Drawer */}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedUserForDetails(u)}
                                className="h-7 text-xs px-3 gap-1"
                                title="Xem chi tiết hồ sơ tài khoản"
                              >
                                <Eye className="w-3.5 h-3.5 text-orbi-primary" />
                                Chi tiết
                              </Button>

                              {/* Nút Cảnh báo -> Mở WarningDialog */}
                              {!isMe && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    setTableWarningTarget({
                                      userId: u.userId,
                                      username: u.username,
                                      fullName: u.fullName,
                                    })
                                  }
                                  className="h-7 text-xs px-3 gap-1"
                                  title="Gửi cảnh báo tới người dùng"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5 text-orbi-primary" />
                                  Cảnh báo
                                </Button>
                              )}

                              {/* Nút Khóa / Mở khóa với Inline 2-Step Confirmation */}
                              {!isMe && (
                                isConfirmingLock ? (
                                  <div className="flex items-center gap-1 animate-scale-in">
                                    <Button
                                      variant={isActive ? 'danger' : 'primary'}
                                      size="sm"
                                      disabled={statusMutation.isPending}
                                      onClick={() => {
                                        statusMutation.mutate({ userId: u.userId, active: !isActive });
                                      }}
                                      className="h-7 text-xs px-2.5"
                                    >
                                      {isActive ? 'Khóa ngay?' : 'Mở ngay?'}
                                    </Button>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setConfirmingLockUserId(null)}
                                      className="h-7 text-xs px-2.5"
                                    >
                                      Hủy
                                    </Button>
                                  </div>
                                ) : (
                                  <Button
                                    variant={isActive ? 'danger' : 'primary'}
                                    size="sm"
                                    onClick={() => setConfirmingLockUserId(u.userId)}
                                    className="h-7 text-xs px-3 gap-1"
                                  >
                                    {isActive ? (
                                      <>
                                        <Lock className="w-3.5 h-3.5" />
                                        Khóa
                                      </>
                                    ) : (
                                      <>
                                        <Unlock className="w-3.5 h-3.5" />
                                        Mở khóa
                                      </>
                                    )}
                                  </Button>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Phân trang Users */}
            {usersData && usersData.totalPages > 1 && (
              <div className="p-4 border-t border-divider-light dark:border-divider-dark flex items-center justify-between text-xs text-orbi-muted">
                <div className="font-mono">
                  Trang {userPage + 1} / {usersData.totalPages} ({usersData.totalElements} người dùng)
                </div>
                <div className="flex gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={userPage <= 0}
                    onClick={() => setUserPage((p) => Math.max(0, p - 1))}
                    className="h-7 text-xs px-3"
                  >
                    Trang trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={usersData.last}
                    onClick={() => setUserPage((p) => p + 1)}
                    className="h-7 text-xs px-3"
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 3: KIỂM DUYỆT BÀI VIẾT ================= */}
        {activeTab === 'posts' && (
          <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark shadow-card overflow-hidden">
            <div className="p-5 border-b border-divider-light dark:border-divider-dark flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-orbi-ink dark:text-[#F5F1EB]">
                  Kiểm duyệt Bài viết ({postsData?.totalElements ?? 0})
                </h3>
                <p className="text-xs text-orbi-muted dark:text-[#9A9086] mt-0.5">
                  Xem chi tiết bài đăng, duyệt cây bình luận phân cấp và xóa bỏ nội dung vi phạm.
                </p>
              </div>
            </div>

            <div className="divide-y divide-divider-light/70 dark:divide-divider-dark">
              {postsLoading ? (
                <div className="p-12 text-center text-xs text-orbi-muted">Đang tải danh sách bài viết...</div>
              ) : !postsData?.content || postsData.content.length === 0 ? (
                <div className="p-12 text-center text-xs text-orbi-muted">Không có bài viết nào trong hệ thống</div>
              ) : (
                postsData.content.map((post) => {
                  const author = post.author;
                  const isConfirmingDelete = confirmingDeletePostId === post.id;

                  return (
                    <div
                      key={post.id}
                      className="p-5 hover:bg-orbi-oat/35 dark:hover:bg-orbi-oat-dark/35 transition-colors"
                    >
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <Avatar
                            src={author?.avatarUrl || undefined}
                            name={author?.displayName || 'Tác giả'}
                            size="md"
                            isVerified={author?.isVerified}
                            className="shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-orbi-ink dark:text-[#F5F1EB] text-xs">
                                {author?.displayName || author?.fullName || 'Người dùng'}
                              </span>
                              {author?.isVerified && <VerifiedBadge size="sm" />}
                              <span className="text-[11px] text-orbi-muted">@{author?.username || 'user'}</span>
                              <span className="text-divider-light dark:text-divider-dark">·</span>
                              <span className="text-[11px] text-orbi-muted">
                                {new Date(post.createdAt).toLocaleString('vi-VN')}
                              </span>
                            </div>

                            {/* Post Snippet */}
                            <p className="text-xs text-orbi-ink/90 dark:text-[#E7E3D9] mt-2 whitespace-pre-wrap line-clamp-3 leading-relaxed">
                              {post.content || <span className="text-orbi-muted italic">(Không có nội dung văn bản)</span>}
                            </p>

                            {/* Media preview */}
                            {post.mediaUrls && post.mediaUrls.length > 0 && (
                              <div className="flex flex-wrap gap-2 mt-2.5">
                                {post.mediaUrls.map((url, idx) => (
                                  <a
                                    key={idx}
                                    href={url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="block relative rounded-xl overflow-hidden border border-divider-light dark:border-divider-dark w-16 h-16 group"
                                  >
                                    <img
                                      src={url}
                                      alt={`Media ${idx + 1}`}
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                    />
                                    <div className="absolute inset-0 bg-[#1F1B18]/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </div>
                                  </a>
                                ))}
                              </div>
                            )}

                            {/* Stats */}
                            <div className="flex items-center gap-3 text-[11px] text-orbi-muted mt-2.5">
                              <span>{post.likesCount || 0} lượt thích</span>
                              <span>·</span>
                              <span className="font-semibold text-orbi-primary">
                                {post.commentsCount || 0} bình luận
                              </span>
                              <span>·</span>
                              <span className="px-2 py-0.5 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark font-mono text-[10px]">
                                {post.visibility}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Thao tác bài viết */}
                        <div className="flex items-center gap-1.5 shrink-0 self-end md:self-start">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedPostForComments(post)}
                            className="h-7 text-xs px-3 gap-1.5"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-orbi-primary" />
                            Duyệt bình luận ({post.commentsCount || 0})
                          </Button>

                          {author && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setTableWarningTarget({
                                  userId: author.userId || author.id || post.authorId || post.userId || '',
                                  username: author.username || 'user',
                                  fullName: author.displayName || author.fullName || 'Tác giả',
                                })
                              }
                              className="h-7 text-xs px-3 gap-1"
                              title="Gửi cảnh báo tới tác giả bài viết"
                            >
                              <AlertTriangle className="w-3.5 h-3.5 text-orbi-primary" />
                              Cảnh báo
                            </Button>
                          )}

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1 animate-scale-in">
                              <Button
                                variant="danger"
                                size="sm"
                                disabled={deletePostMutation.isPending}
                                onClick={() => {
                                  deletePostMutation.mutate(post.id);
                                }}
                                className="h-7 text-xs px-2.5"
                              >
                                Xóa ngay?
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setConfirmingDeletePostId(null)}
                                className="h-7 text-xs px-2.5"
                              >
                                Hủy
                              </Button>
                            </div>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setConfirmingDeletePostId(post.id)}
                              className="h-7 text-xs px-3 gap-1 bg-[#FFDAD6]/60 dark:bg-rose-950/40 text-[#93000A] dark:text-rose-300 border-[#F5B7B1] dark:border-rose-800/80 hover:bg-[#FFDAD6]"
                              title="Xóa bài viết"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Xóa
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Phân trang Posts */}
            {postsData && postsData.totalPages > 1 && (
              <div className="p-4 border-t border-divider-light dark:border-divider-dark flex items-center justify-between text-xs text-orbi-muted">
                <div className="font-mono">
                  Trang {postPage + 1} / {postsData.totalPages} ({postsData.totalElements} bài viết)
                </div>
                <div className="flex gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={postPage <= 0}
                    onClick={() => setPostPage((p) => Math.max(0, p - 1))}
                    className="h-7 text-xs px-3"
                  >
                    Trang trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={postsData.last}
                    onClick={() => setPostPage((p) => p + 1)}
                    className="h-7 text-xs px-3"
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 4: LỊCH SỬ MUA TÍCH XANH ================= */}
        {activeTab === 'payments' && (
          <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark shadow-card overflow-hidden">
            <div className="p-5 border-b border-divider-light dark:border-divider-dark flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-orbi-ink dark:text-[#F5F1EB]">
                  Lịch sử Mua Tích Xanh VIP ({stats?.totalVipOrders ?? 0})
                </h3>
                <p className="text-xs text-orbi-muted dark:text-[#9A9086] mt-0.5">
                  Nhật ký giao dịch nâng cấp tài khoản tích xanh thanh toán qua VNPay.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-orbi-oat dark:bg-orbi-oat-dark border-b border-divider-light dark:border-divider-dark text-xs font-semibold text-orbi-muted dark:text-[#B5ABA1]">
                  <tr>
                    <th className="px-6 py-3">Mã đơn hàng</th>
                    <th className="px-6 py-3">Người dùng</th>
                    <th className="px-6 py-3">Gói VIP</th>
                    <th className="px-6 py-3">Số tiền</th>
                    <th className="px-6 py-3">Cổng GD</th>
                    <th className="px-6 py-3">Mã GD / Ngân hàng</th>
                    <th className="px-6 py-3">Trạng thái</th>
                    <th className="px-6 py-3 text-right">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider-light/70 dark:divide-divider-dark">
                  {paymentsLoading ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-xs text-orbi-muted">
                        Đang tải danh sách giao dịch...
                      </td>
                    </tr>
                  ) : !paymentsData?.content || paymentsData.content.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-xs text-orbi-muted">
                        Chưa có giao dịch tích xanh nào được ghi nhận
                      </td>
                    </tr>
                  ) : (
                    paymentsData.content.map((order: AdminPaymentOrder) => {
                      const isSuccess = order.status === 'SUCCESS' || order.status === 'COMPLETED';
                      const isPending = order.status === 'PENDING';

                      return (
                        <tr
                          key={order.id}
                          className="hover:bg-orbi-oat/40 dark:hover:bg-orbi-oat-dark/40 transition-colors"
                        >
                          <td className="px-6 py-3.5 whitespace-nowrap font-mono text-xs font-bold text-orbi-ink dark:text-[#F5F1EB]">
                            #{order.orderCode}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <Avatar
                                src={order.avatarUrl || undefined}
                                name={order.fullName}
                                size="xs"
                                className="shrink-0"
                              />
                              <div>
                                <div className="font-semibold text-orbi-ink dark:text-[#F5F1EB] text-xs">
                                  {order.fullName}
                                </div>
                                <div className="text-[11px] text-orbi-muted">@{order.username}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-xs text-orbi-muted dark:text-[#B5ABA1]">
                            {order.packageType === 'ONE_MONTH' ? 'Gói 1 tháng (30 ngày)' : order.packageType}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-xs font-bold text-orbi-primary font-mono">
                            {formatVnd(order.amount)}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-xs">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#D6EFFA] dark:bg-sky-950/50 text-[#003547] dark:text-sky-200 font-semibold text-[11px]">
                              {order.paymentMethod || 'VNPAY'}
                            </span>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-xs text-orbi-muted font-mono">
                            <div>GD: {order.transactionNo || '—'}</div>
                            <div className="text-[10px] opacity-80">NH: {order.bankCode || '—'}</div>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            {isSuccess ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#D8EDE1] text-[#1E4634] dark:bg-[#1F372B] dark:text-[#A9D7BE]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Thành công
                              </span>
                            ) : isPending ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orbi-oat text-orbi-muted dark:bg-orbi-oat-dark dark:text-[#B5ABA1]">
                                <Clock className="w-3.5 h-3.5" />
                                Chờ xử lý
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FFDAD6] text-[#93000A] dark:bg-rose-950/60 dark:text-rose-300">
                                <XCircle className="w-3.5 h-3.5" />
                                Thất bại
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-right text-xs text-orbi-muted">
                            {new Date(order.createdAt).toLocaleString('vi-VN')}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Phân trang Payments */}
            {paymentsData && paymentsData.totalPages > 1 && (
              <div className="p-4 border-t border-divider-light dark:border-divider-dark flex items-center justify-between text-xs text-orbi-muted">
                <div className="font-mono">
                  Trang {paymentPage + 1} / {paymentsData.totalPages} ({paymentsData.totalElements} giao dịch)
                </div>
                <div className="flex gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={paymentPage <= 0}
                    onClick={() => setPaymentPage((p) => Math.max(0, p - 1))}
                    className="h-7 text-xs px-3"
                  >
                    Trang trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={paymentsData.last}
                    onClick={() => setPaymentPage((p) => p + 1)}
                    className="h-7 text-xs px-3"
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ================= RIGHT SLIDE-OVER DRAWER 1: USER DETAILS ================= */}
      <UserDetailDrawer
        user={selectedUserForDetails}
        currentUserId={currentUser?.userId}
        isLockPending={statusMutation.isPending}
        isWarnPending={warnUserMutation.isPending}
        onClose={() => setSelectedUserForDetails(null)}
        onToggleStatus={(userId, currentActive) => {
          statusMutation.mutate({ userId, active: !currentActive });
        }}
        onSendWarning={(userId, reason) => {
          warnUserMutation.mutate({ userId, reason });
        }}
      />

      {/* ================= RIGHT SLIDE-OVER DRAWER 2: POST & COMMENTS MODERATION ================= */}
      <PostModerationDrawer
        post={selectedPostForComments}
        comments={commentsList}
        isLoadingComments={postCommentsLoading}
        isDeletePostPending={deletePostMutation.isPending}
        isDeleteCommentPending={deleteCommentMutation.isPending}
        isWarnPending={warnUserMutation.isPending}
        onClose={() => setSelectedPostForComments(null)}
        onDeletePost={(postId) => {
          deletePostMutation.mutate(postId);
        }}
        onDeleteComment={(postId, commentId) => {
          deleteCommentMutation.mutate({ postId, commentId });
        }}
        onSendWarning={(userId, reason) => {
          warnUserMutation.mutate({ userId, reason });
        }}
      />

      {/* ================= DIALOG: GỬI CẢNH BÁO TỪ BẢNG (KHI KHÔNG MỞ DRAWER) ================= */}
      <WarningDialog
        target={tableWarningTarget}
        isPending={warnUserMutation.isPending}
        onClose={() => setTableWarningTarget(null)}
        onSubmit={(userId, reason) => {
          warnUserMutation.mutate({ userId, reason });
        }}
      />
    </div>
  );
};

export default AdminDashboardPage;
