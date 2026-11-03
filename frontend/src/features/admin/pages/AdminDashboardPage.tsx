import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck,
  Users,
  FileText,
  CreditCard,
  Lock,
  Unlock,
  Trash2,
  TrendingUp,
  AlertTriangle,
  RefreshCw,
  Search,
  ExternalLink,
} from 'lucide-react';
import { adminApi } from '../api/adminApi';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { toast } from 'sonner';

type ActiveTab = 'overview' | 'users' | 'posts';

export const AdminDashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { currentUser } = useAuthStore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [userPage, setUserPage] = useState(0);
  const [postPage, setPostPage] = useState(0);
  const [userSearch, setUserSearch] = useState('');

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

  // Mutation: Khóa / Mở khóa tài khoản
  const statusMutation = useMutation({
    mutationFn: ({ userId, active }: { userId: string; active: boolean }) =>
      adminApi.updateUserStatus(userId, active),
    onSuccess: (_, { active }) => {
      toast.success(active ? 'Đã mở khóa tài khoản thành công' : 'Đã khóa tài khoản người dùng thành công');
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
    },
    onError: () => {
      toast.error('Có lỗi xảy ra khi cập nhật trạng thái người dùng');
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
    },
    onError: () => {
      toast.error('Không thể xóa bài viết. Vui lòng thử lại sau.');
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
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header Quản trị */}
        <div className="bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-blue-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Bảng điều khiển Quản trị viên</h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                  Admin Master
                </span>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Giám sát hệ thống, quản lý người dùng 3 cấp độ (Guest, User, Admin) và kiểm duyệt nội dung.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                refetchStats();
                queryClient.invalidateQueries({ queryKey: ['admin'] });
                toast.info('Đang làm mới dữ liệu...');
              }}
              className="gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Làm mới
            </Button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 space-x-8">
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-4 px-1 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 ${
              activeTab === 'overview'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            Tổng quan hệ thống
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`pb-4 px-1 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 ${
              activeTab === 'users'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Users className="w-4 h-4" />
            Quản lý người dùng ({usersData?.totalElements ?? '...'})
          </button>
          <button
            onClick={() => setActiveTab('posts')}
            className={`pb-4 px-1 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 ${
              activeTab === 'posts'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            Kiểm duyệt bài viết ({postsData?.totalElements ?? '...'})
          </button>
        </div>

        {/* Tab 1: Tổng quan KPIs */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Thẻ 1: Tổng người dùng */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Users className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-500 dark:text-slate-400">Tổng người dùng</div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                    {statsLoading ? '...' : (stats?.totalUsers ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Thẻ 2: Tổng bài viết */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-500 dark:text-slate-400">Tổng bài viết</div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                    {statsLoading ? '...' : (stats?.totalPosts ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Thẻ 3: Đơn hàng VIP */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <CreditCard className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-500 dark:text-slate-400">Giao dịch VIP</div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                    {statsLoading ? '...' : (stats?.totalVipOrders ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Thẻ 4: Tổng doanh thu */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <TrendingUp className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-500 dark:text-slate-400">Doanh thu VNPay</div>
                  <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                    {statsLoading ? '...' : formatVnd(stats?.totalRevenue ?? 0)}
                  </div>
                </div>
              </div>
            </div>

            {/* Khối mô tả kiến trúc & Nhóm người dùng */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  Mô hình Phân quyền Người dùng (RBAC)
                </h3>
                <div className="space-y-3">
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/80 dark:border-slate-700/80 flex items-start gap-3">
                    <span className="px-2 py-0.5 bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300 rounded font-mono text-xs font-bold">
                      GUEST
                    </span>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <strong>Khách vãng lai:</strong> Chưa đăng nhập, chỉ xem các bài viết công khai (PUBLIC), xem trang cá nhân cơ bản và tìm kiếm không chứa dữ liệu bạn bè riêng tư.
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/80 dark:border-slate-700/80 flex items-start gap-3">
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 rounded font-mono text-xs font-bold">
                      ROLE_USER
                    </span>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <strong>Thành viên chính thức:</strong> Đăng bài viết, tương tác thích / bình luận, kết bạn, nhắn tin thời gian thực, nâng cấp tích xanh VIP thanh toán qua VNPay.
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/80 dark:border-slate-700/80 flex items-start gap-3">
                    <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 rounded font-mono text-xs font-bold">
                      ROLE_ADMIN
                    </span>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <strong>Quản trị viên hệ thống:</strong> Toàn quyền truy cập Dashboard, theo dõi KPI doanh thu, khóa/mở khóa tài khoản người dùng vi phạm, xóa bài viết vi phạm tiêu chuẩn cộng đồng.
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-500" />
                  Trạng thái Hệ thống Microservices
                </h3>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/30">
                    <span className="font-medium text-slate-700 dark:text-slate-300">API Gateway (8080) & Auth Service (8081)</span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      Hoạt động
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/30">
                    <span className="font-medium text-slate-700 dark:text-slate-300">User & Payment Service (8082)</span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      Hoạt động
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/30">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Post & Feed Service (8084)</span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      Hoạt động
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/30">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Redis Cache & Flyway Migrations</span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Đồng bộ
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Quản lý Người dùng */}
        {activeTab === 'users' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Danh sách Thành viên</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Quản lý quyền hạn và khóa/mở khóa tài khoản thành viên vi phạm quy tắc.
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Tìm tên, username hoặc ID..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-3.5">Người dùng</th>
                    <th className="px-6 py-3.5">Username</th>
                    <th className="px-6 py-3.5">Vai trò</th>
                    <th className="px-6 py-3.5">Trạng thái</th>
                    <th className="px-6 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {usersLoading ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                        Đang tải danh sách người dùng...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                        Không tìm thấy người dùng nào phù hợp
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isMe = currentUser?.userId === u.userId;
                      const isAdmin = u.role === 'ROLE_ADMIN';
                      const isActive = u.isActive ?? true;

                      return (
                        <tr key={u.id || u.userId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <Avatar
                                src={u.avatarUrl || undefined}
                                name={u.fullName}
                                size="md"
                                className="w-10 h-10 rounded-full"
                              />
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                                  {u.fullName || 'Người dùng'}
                                  {u.isVerified && <VerifiedBadge size="sm" />}
                                  {isMe && (
                                    <span className="text-[10px] px-1.5 py-0.2 bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 rounded font-normal">
                                      Bạn
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-400 font-mono">
                                  ID: {u.userId.slice(0, 8)}...
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-slate-600 dark:text-slate-300 font-medium">
                            @{u.username || 'unknown'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {isAdmin ? (
                              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                                Quản trị viên
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                Thành viên
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {isActive ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Hoạt động
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                                <Lock className="w-3 h-3" />
                                Đã bị khóa
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right">
                            {isMe ? (
                              <span className="text-xs text-slate-400 italic">Không thể tự khóa</span>
                            ) : (
                              <Button
                                variant={isActive ? 'danger' : 'primary'}
                                size="sm"
                                disabled={statusMutation.isPending}
                                onClick={() => {
                                  const confirmMsg = isActive
                                    ? `Bạn có chắc chắn muốn KHÓA tài khoản "${u.fullName}" (@${u.username}) không?`
                                    : `Bạn có muốn MỞ KHÓA tài khoản "${u.fullName}" không?`;
                                  if (window.confirm(confirmMsg)) {
                                    statusMutation.mutate({ userId: u.userId, active: !isActive });
                                  }
                                }}
                                className="gap-1.5 text-xs"
                              >
                                {isActive ? (
                                  <>
                                    <Lock className="w-3.5 h-3.5" />
                                    Khóa tài khoản
                                  </>
                                ) : (
                                  <>
                                    <Unlock className="w-3.5 h-3.5" />
                                    Mở khóa
                                  </>
                                )}
                              </Button>
                            )}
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
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm">
                <div className="text-slate-500">
                  Trang {userPage + 1} / {usersData.totalPages} ({usersData.totalElements} người dùng)
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={userPage <= 0}
                    onClick={() => setUserPage((p) => Math.max(0, p - 1))}
                  >
                    Trang trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={usersData.last}
                    onClick={() => setUserPage((p) => p + 1)}
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Kiểm duyệt Bài viết */}
        {activeTab === 'posts' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Kiểm duyệt Nội dung Bài viết</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Xóa bỏ kịp thời các bài viết vi phạm pháp luật, ngôn từ thù địch hoặc spam rác.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {postsLoading ? (
                <div className="p-12 text-center text-slate-500">Đang tải danh sách bài viết...</div>
              ) : !postsData?.content || postsData.content.length === 0 ? (
                <div className="p-12 text-center text-slate-500">Không có bài viết nào trong hệ thống</div>
              ) : (
                postsData.content.map((post) => {
                  const author = post.author;
                  return (
                    <div key={post.id} className="p-6 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <Avatar
                            src={author?.avatarUrl || undefined}
                            name={author?.displayName || 'Tác giả'}
                            size="md"
                            className="w-10 h-10 rounded-full flex-shrink-0"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {author?.displayName || author?.fullName || 'Người dùng'}
                              </span>
                              {author?.isVerified && <VerifiedBadge size="sm" />}
                              <span className="text-xs text-slate-400">@{author?.username || 'user'}</span>
                              <span className="text-slate-300 dark:text-slate-700">•</span>
                              <span className="text-xs text-slate-400">
                                {new Date(post.createdAt).toLocaleString('vi-VN')}
                              </span>
                            </div>

                            {/* Nội dung bài viết */}
                            <p className="text-sm text-slate-800 dark:text-slate-200 mt-2 whitespace-pre-wrap">
                              {post.content || <span className="text-slate-400 italic">(Không có nội dung văn bản)</span>}
                            </p>

                            {/* Media đính kèm (nếu có) */}
                            {post.mediaUrls && post.mediaUrls.length > 0 && (
                              <div className="flex flex-wrap gap-2 mt-3">
                                {post.mediaUrls.map((url, idx) => (
                                  <a
                                    key={idx}
                                    href={url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="block relative group overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 w-24 h-24"
                                  >
                                    <img
                                      src={url}
                                      alt={`Media ${idx + 1}`}
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                    />
                                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                                      <ExternalLink className="w-4 h-4" />
                                    </div>
                                  </a>
                                ))}
                              </div>
                            )}

                            {/* Thống kê tương tác */}
                            <div className="flex items-center gap-4 text-xs text-slate-500 mt-3">
                              <span>Lượt thích: {post.likesCount || 0}</span>
                              <span>Bình luận: {post.commentsCount || 0}</span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px]">
                                {post.visibility}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Nút Xóa bởi Admin */}
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={deletePostMutation.isPending}
                          onClick={() => {
                            if (window.confirm('Bạn có chắc chắn muốn XÓA bài viết này khỏi hệ thống không? Hành động này không thể hoàn tác.')) {
                              deletePostMutation.mutate(post.id);
                            }
                          }}
                          className="gap-1.5 flex-shrink-0 text-xs"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Xóa bài viết
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Phân trang Posts */}
            {postsData && postsData.totalPages > 1 && (
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm">
                <div className="text-slate-500">
                  Trang {postPage + 1} / {postsData.totalPages} ({postsData.totalElements} bài viết)
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={postPage <= 0}
                    onClick={() => setPostPage((p) => Math.max(0, p - 1))}
                  >
                    Trang trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={postsData.last}
                    onClick={() => setPostPage((p) => p + 1)}
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDashboardPage;
