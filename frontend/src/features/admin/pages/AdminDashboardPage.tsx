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
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Minimalist Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-800/80">
                Admin Control Center
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span className="text-xs text-slate-400">Hệ thống điều phối tập trung</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Bảng điều khiển Quản trị viên
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                refetchStats();
                queryClient.invalidateQueries({ queryKey: ['admin'] });
                toast.success('Đã cập nhật dữ liệu mới nhất');
              }}
              className="text-xs h-8 gap-1.5 text-slate-600 dark:text-slate-300"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Làm mới
            </Button>
          </div>
        </div>

        {/* Minimalist Tab Navigation Bar */}
        <div className="bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-1 overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            Tổng quan
          </button>

          <button
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'users'
                ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <Users className="w-4 h-4" />
            Người dùng
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                activeTab === 'users'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {usersData?.totalElements ?? '...'}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('posts')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'posts'
                ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <FileText className="w-4 h-4" />
            Kiểm duyệt bài viết
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                activeTab === 'posts'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {postsData?.totalElements ?? '...'}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('payments')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'payments'
                ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            Lịch sử VIP
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                activeTab === 'payments'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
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
                className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-800 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Tổng người dùng
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white mt-3">
                  {statsLoading ? '...' : (stats?.totalUsers ?? 0).toLocaleString()}
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                  <span className="text-slate-400">Quản lý tài khoản</span>
                  <span className="text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Xem danh sách <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>

              {/* Thẻ 2: Tổng bài viết */}
              <div
                onClick={() => setActiveTab('posts')}
                className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-800 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Tổng bài viết
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <FileText className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white mt-3">
                  {statsLoading ? '...' : (stats?.totalPosts ?? 0).toLocaleString()}
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                  <span className="text-slate-400">Kiểm duyệt nội dung</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Kiểm duyệt <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>

              {/* Thẻ 3: Đơn hàng VIP */}
              <div
                onClick={() => setActiveTab('payments')}
                className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-purple-300 dark:hover:border-purple-800 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Giao dịch tích xanh
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <CreditCard className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white mt-3">
                  {statsLoading ? '...' : (stats?.totalVipOrders ?? 0).toLocaleString()}
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                  <span className="text-slate-400">Gói VIP 30 ngày</span>
                  <span className="text-purple-600 dark:text-purple-400 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Lịch sử <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>

              {/* Thẻ 4: Doanh thu VNPay */}
              <div
                onClick={() => setActiveTab('payments')}
                className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-amber-300 dark:hover:border-amber-800 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Doanh thu thanh toán
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-3 truncate">
                  {statsLoading ? '...' : formatVnd(stats?.totalRevenue ?? 0)}
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                  <span className="text-slate-400">Cổng VNPay Sandbox</span>
                  <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Chi tiết <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Status Strip */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Trạng thái Hệ thống & Hạ tầng Microservices
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Hệ sinh thái dịch vụ phân tán kết nối qua Kafka Message Broker & Redis In-Memory Cache
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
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
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/80 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{s.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">Port :{s.port}</div>
                    </div>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: QUẢN LÝ NGƯỜI DÙNG ================= */}
        {activeTab === 'users' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            {/* Table Header & Search */}
            <div className="p-5 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/40 dark:bg-slate-900/40">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Danh sách Người dùng ({usersData?.totalElements ?? 0})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Quản lý quyền hạn, xem chi tiết hồ sơ và khóa/mở khóa tài khoản theo thời gian thực.
                </p>
              </div>

              {/* Search bar with instant clear */}
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Tìm tên, @username hoặc ID..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-colors"
                />
                {userSearch && (
                  <button
                    onClick={() => setUserSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Users Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-3.5">Người dùng</th>
                    <th className="px-6 py-3.5">Username</th>
                    <th className="px-6 py-3.5">Vai trò</th>
                    <th className="px-6 py-3.5">Trạng thái</th>
                    <th className="px-6 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {usersLoading ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-xs text-slate-400">
                        Đang tải danh sách người dùng...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-xs text-slate-400">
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
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <Avatar
                                src={u.avatarUrl || undefined}
                                name={u.fullName}
                                size="sm"
                                className="w-9 h-9 rounded-full ring-2 ring-slate-100 dark:ring-slate-800 shrink-0"
                              />
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 text-xs">
                                  {u.fullName || 'Người dùng'}
                                  {u.isVerified && <VerifiedBadge size="sm" />}
                                  {isMe && (
                                    <span className="text-[10px] px-1.5 py-0.2 bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400 rounded-md font-semibold">
                                      Bạn
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400 font-mono">
                                  ID: {u.userId.slice(0, 8)}...
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-6 py-3.5 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300 font-medium">
                            @{u.username || 'unknown'}
                          </td>

                          <td className="px-6 py-3.5 whitespace-nowrap">
                            {isAdmin ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-800/80">
                                Quản trị viên
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                Người dùng
                              </span>
                            )}
                          </td>

                          <td className="px-6 py-3.5 whitespace-nowrap">
                            {isActive ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Hoạt động
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                                <Lock className="w-3 h-3 text-rose-500" />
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
                                className="h-7 text-xs px-2.5 gap-1 text-slate-700 dark:text-slate-200"
                                title="Xem chi tiết hồ sơ tài khoản"
                              >
                                <Eye className="w-3.5 h-3.5 text-indigo-500" />
                                Chi tiết
                              </Button>

                              {/* Nút Cảnh báo -> Mở WarningDialog */}
                              {!isMe && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    setTableWarningTarget({
                                      userId: u.userId,
                                      username: u.username,
                                      fullName: u.fullName,
                                    })
                                  }
                                  className="h-7 text-xs px-2.5 gap-1 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/80 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                                  title="Gửi cảnh báo tới người dùng"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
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
                                      className="h-7 text-xs px-2"
                                    >
                                      {isActive ? 'Khóa ngay?' : 'Mở ngay?'}
                                    </Button>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setConfirmingLockUserId(null)}
                                      className="h-7 text-xs px-2"
                                    >
                                      Hủy
                                    </Button>
                                  </div>
                                ) : (
                                  <Button
                                    variant={isActive ? 'danger' : 'primary'}
                                    size="sm"
                                    onClick={() => setConfirmingLockUserId(u.userId)}
                                    className="h-7 text-xs px-2.5 gap-1"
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
              <div className="p-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <div>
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
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between bg-slate-50/40 dark:bg-slate-900/40">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Kiểm duyệt Bài viết ({postsData?.totalElements ?? 0})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Xem chi tiết bài đăng, duyệt cây bình luận phân cấp và xóa bỏ nội dung vi phạm.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {postsLoading ? (
                <div className="p-12 text-center text-xs text-slate-400">Đang tải danh sách bài viết...</div>
              ) : !postsData?.content || postsData.content.length === 0 ? (
                <div className="p-12 text-center text-xs text-slate-400">Không có bài viết nào trong hệ thống</div>
              ) : (
                postsData.content.map((post) => {
                  const author = post.author;
                  const isConfirmingDelete = confirmingDeletePostId === post.id;

                  return (
                    <div
                      key={post.id}
                      className="p-5 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <Avatar
                            src={author?.avatarUrl || undefined}
                            name={author?.displayName || 'Tác giả'}
                            size="md"
                            className="w-10 h-10 rounded-full shrink-0 ring-2 ring-slate-100 dark:ring-slate-800"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-slate-900 dark:text-white text-xs">
                                {author?.displayName || author?.fullName || 'Người dùng'}
                              </span>
                              {author?.isVerified && <VerifiedBadge size="sm" />}
                              <span className="text-[11px] text-slate-400">@{author?.username || 'user'}</span>
                              <span className="text-slate-300 dark:text-slate-700">•</span>
                              <span className="text-[11px] text-slate-400">
                                {new Date(post.createdAt).toLocaleString('vi-VN')}
                              </span>
                            </div>

                            {/* Post Snippet */}
                            <p className="text-xs text-slate-800 dark:text-slate-200 mt-2 whitespace-pre-wrap line-clamp-3 leading-relaxed">
                              {post.content || <span className="text-slate-400 italic">(Không có nội dung văn bản)</span>}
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
                                    className="block relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 w-16 h-16 group"
                                  >
                                    <img
                                      src={url}
                                      alt={`Media ${idx + 1}`}
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                    />
                                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </div>
                                  </a>
                                ))}
                              </div>
                            )}

                            {/* Stats */}
                            <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-2.5">
                              <span>{post.likesCount || 0} lượt thích</span>
                              <span>•</span>
                              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                                {post.commentsCount || 0} bình luận
                              </span>
                              <span>•</span>
                              <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">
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
                            className="h-7 text-xs px-2.5 gap-1.5 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/60 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Duyệt bình luận ({post.commentsCount || 0})
                          </Button>

                          {author && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setTableWarningTarget({
                                  userId: author.userId || author.id || post.authorId || post.userId || '',
                                  username: author.username || 'user',
                                  fullName: author.displayName || author.fullName || 'Tác giả',
                                })
                              }
                              className="h-7 text-xs px-2.5 gap-1 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/80 hover:bg-amber-50"
                              title="Gửi cảnh báo tới tác giả bài viết"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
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
                                className="h-7 text-xs px-2"
                              >
                                Xóa ngay?
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setConfirmingDeletePostId(null)}
                                className="h-7 text-xs px-2"
                              >
                                Hủy
                              </Button>
                            </div>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setConfirmingDeletePostId(post.id)}
                              className="h-7 text-xs px-2.5 gap-1 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/80 hover:bg-rose-50 dark:hover:bg-rose-950/30"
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
              <div className="p-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <div>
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
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between bg-slate-50/40 dark:bg-slate-900/40">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Lịch sử Mua Tích Xanh VIP ({stats?.totalVipOrders ?? 0})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Nhật ký giao dịch nâng cấp tài khoản tích xanh VIP thanh toán qua VNPay.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-3.5">Mã đơn hàng</th>
                    <th className="px-6 py-3.5">Người dùng</th>
                    <th className="px-6 py-3.5">Gói VIP</th>
                    <th className="px-6 py-3.5">Số tiền</th>
                    <th className="px-6 py-3.5">Cổng GD</th>
                    <th className="px-6 py-3.5">Mã GD / Ngân hàng</th>
                    <th className="px-6 py-3.5">Trạng thái</th>
                    <th className="px-6 py-3.5 text-right">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paymentsLoading ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-xs text-slate-400">
                        Đang tải danh sách giao dịch...
                      </td>
                    </tr>
                  ) : !paymentsData?.content || paymentsData.content.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-xs text-slate-400">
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
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-6 py-3.5 whitespace-nowrap font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                            #{order.orderCode}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <Avatar
                                src={order.avatarUrl || undefined}
                                name={order.fullName}
                                size="sm"
                                className="w-7 h-7 rounded-full shrink-0"
                              />
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white text-xs">
                                  {order.fullName}
                                </div>
                                <div className="text-[11px] text-slate-400">@{order.username}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-xs text-slate-700 dark:text-slate-300">
                            {order.packageType === 'ONE_MONTH' ? 'Gói 1 tháng (30 ngày)' : order.packageType}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-xs font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                            {formatVnd(order.amount)}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-xs">
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold text-[11px]">
                              {order.paymentMethod || 'VNPAY'}
                            </span>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-xs text-slate-500 font-mono">
                            <div>GD: {order.transactionNo || '—'}</div>
                            <div className="text-[10px] text-slate-400">NH: {order.bankCode || '—'}</div>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            {isSuccess ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                                Thành công
                              </span>
                            ) : isPending ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                                <Clock className="w-3.5 h-3.5 text-amber-500" />
                                Chờ xử lý
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                                <XCircle className="w-3.5 h-3.5 text-rose-500" />
                                Thất bại
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-right text-xs text-slate-400">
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
              <div className="p-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <div>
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
