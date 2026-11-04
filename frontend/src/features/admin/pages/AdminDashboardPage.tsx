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
  Send,
  MessageSquare,
  X,
  User as UserIcon,
  Calendar,
  CornerDownRight,
} from 'lucide-react';
import { adminApi } from '../api/adminApi';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { AdminPaymentOrder, AdminUserItem, CommentResponse, PostResponse } from '@/types';
import { toast } from 'sonner';

type ActiveTab = 'overview' | 'users' | 'posts' | 'payments';

export const AdminDashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { currentUser } = useAuthStore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [userPage, setUserPage] = useState(0);
  const [postPage, setPostPage] = useState(0);
  const [paymentPage, setPaymentPage] = useState(0);
  const [userSearch, setUserSearch] = useState('');

  // Modals state
  const [selectedUserForDetails, setSelectedUserForDetails] = useState<AdminUserItem | null>(null);
  const [warningTarget, setWarningTarget] = useState<{
    userId: string;
    username: string;
    fullName: string;
  } | null>(null);
  const [warningReason, setWarningReason] = useState('');
  const [selectedPostForComments, setSelectedPostForComments] = useState<PostResponse | null>(null);

  // 1. Query KPI Stats
  const { data: stats, isLoading: statsLoading } = useQuery({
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

  // 4. Query Payments (Lịch sử mua tích xanh)
  const { data: paymentsData, isLoading: paymentsLoading } = useQuery({
    queryKey: ['admin', 'payments', paymentPage],
    queryFn: () => adminApi.getPayments(paymentPage, 10),
    enabled: activeTab === 'payments',
  });

  // 5. Query Comments for Selected Post Modal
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

  const totalCommentsCount = commentsList.reduce(
    (acc: number, c: CommentResponse) => acc + 1 + (c.replies?.length || 0),
    0
  );

  // Mutation: Khóa / Mở khóa tài khoản
  const statusMutation = useMutation({
    mutationFn: ({ userId, active }: { userId: string; active: boolean }) =>
      adminApi.updateUserStatus(userId, active),
    onSuccess: (_, { active, userId }) => {
      toast.success(active ? 'Đã mở khóa tài khoản thành công' : 'Đã khóa tài khoản người dùng thành công');
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
      if (selectedUserForDetails && selectedUserForDetails.userId === userId) {
        setSelectedUserForDetails({ ...selectedUserForDetails, isActive: active });
      }
    },
    onError: () => {
      toast.error('Có lỗi xảy ra khi cập nhật trạng thái người dùng');
    },
  });

  // Mutation: Gửi cảnh báo người dùng
  const warnUserMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      adminApi.warnUser(userId, reason),
    onSuccess: () => {
      toast.success(`Đã gửi thông báo cảnh báo thành công tới @${warningTarget?.username}`);
      setWarningTarget(null);
      setWarningReason('');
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
      if (selectedPostForComments) {
        setSelectedPostForComments(null);
      }
    },
    onError: () => {
      toast.error('Không thể xóa bài viết. Vui lòng thử lại sau.');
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

  const handleOpenWarning = (user: { userId: string; username: string; fullName: string }) => {
    setWarningTarget(user);
    setWarningReason('');
  };

  const handleSendWarning = (e: React.FormEvent) => {
    e.preventDefault();
    if (!warningTarget || !warningReason.trim()) {
      toast.error('Vui lòng nhập lý do cảnh báo');
      return;
    }
    warnUserMutation.mutate({ userId: warningTarget.userId, reason: warningReason.trim() });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 space-x-8 overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-4 px-1 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 whitespace-nowrap ${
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
            className={`pb-4 px-1 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 whitespace-nowrap ${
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
            className={`pb-4 px-1 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 whitespace-nowrap ${
              activeTab === 'posts'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            Kiểm duyệt bài viết ({postsData?.totalElements ?? '...'})
          </button>
          <button
            onClick={() => setActiveTab('payments')}
            className={`pb-4 px-1 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 whitespace-nowrap ${
              activeTab === 'payments'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            Lịch sử mua tích xanh ({stats?.totalVipOrders ?? '...'})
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
          </div>
        )}

        {/* Tab 2: Quản lý Người dùng */}
        {activeTab === 'users' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Danh sách Người dùng</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Quản lý quyền hạn và khóa/mở khóa tài khoản người dùng vi phạm quy tắc.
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
                                Người dùng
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
                            <div className="flex items-center justify-end gap-2">
                              {/* Nút Xem thông tin tài khoản */}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedUserForDetails(u)}
                                className="gap-1.5 text-xs text-slate-700 dark:text-slate-200"
                                title="Xem thông tin chi tiết tài khoản"
                              >
                                <Eye className="w-3.5 h-3.5 text-indigo-500" />
                                Thông tin
                              </Button>

                              {/* Nút Gửi cảnh báo */}
                              {!isMe && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleOpenWarning(u)}
                                  className="gap-1.5 text-xs text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                                  title="Gửi cảnh báo tới người dùng"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Cảnh báo
                                </Button>
                              )}

                              {/* Nút Khóa / Mở khóa */}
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
                                      Khóa
                                    </>
                                  ) : (
                                    <>
                                      <Unlock className="w-3.5 h-3.5" />
                                      Mở khóa
                                    </>
                                  )}
                                </Button>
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
                  Kiểm tra chi tiết nội dung, quản lý bình luận và xóa bỏ bài viết vi phạm tiêu chuẩn cộng đồng.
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
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <Avatar
                            src={author?.avatarUrl || undefined}
                            name={author?.displayName || 'Tác giả'}
                            size="md"
                            className="w-10 h-10 rounded-full flex-shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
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
                            <p className="text-sm text-slate-800 dark:text-slate-200 mt-2 whitespace-pre-wrap line-clamp-3">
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
                                    className="block relative group overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 w-20 h-20"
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
                              <span className="font-medium text-indigo-600 dark:text-indigo-400">
                                Bình luận: {post.commentsCount || 0}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px]">
                                {post.visibility}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Các nút thao tác */}
                        <div className="flex items-center gap-2 flex-shrink-0 self-end md:self-start">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedPostForComments(post)}
                            className="gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/60 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Xem chi tiết & Bình luận
                          </Button>

                          {author && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                handleOpenWarning({
                                  userId: author.userId || author.id || post.authorId || post.userId || '',
                                  username: author.username || 'user',
                                  fullName: author.displayName || author.fullName || 'Người dùng',
                                })
                              }
                              className="gap-1.5 text-xs text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800 hover:bg-amber-50"
                              title="Gửi cảnh báo tới tác giả bài viết"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Cảnh báo
                            </Button>
                          )}

                          <Button
                            variant="danger"
                            size="sm"
                            disabled={deletePostMutation.isPending}
                            onClick={() => {
                              if (window.confirm('Bạn có chắc chắn muốn XÓA bài viết này khỏi hệ thống không? Hành động này không thể hoàn tác.')) {
                                deletePostMutation.mutate(post.id);
                              }
                            }}
                            className="gap-1.5 text-xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Xóa
                          </Button>
                        </div>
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

        {/* Tab 4: Lịch sử mua tích xanh */}
        {activeTab === 'payments' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Lịch sử Mua Tích Xanh (VIP)</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Danh sách giao dịch nâng cấp tài khoản tích xanh VIP thanh toán qua VNPay.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-3.5">Mã đơn hàng</th>
                    <th className="px-6 py-3.5">Người dùng</th>
                    <th className="px-6 py-3.5">Gói VIP</th>
                    <th className="px-6 py-3.5">Số tiền</th>
                    <th className="px-6 py-3.5">Cổng thanh toán</th>
                    <th className="px-6 py-3.5">Mã GD / Ngân hàng</th>
                    <th className="px-6 py-3.5">Trạng thái</th>
                    <th className="px-6 py-3.5 text-right">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {paymentsLoading ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-slate-500">
                        Đang tải danh sách giao dịch...
                      </td>
                    </tr>
                  ) : !paymentsData?.content || paymentsData.content.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-slate-500">
                        Chưa có giao dịch tích xanh nào được ghi nhận
                      </td>
                    </tr>
                  ) : (
                    paymentsData.content.map((order: AdminPaymentOrder) => {
                      const isSuccess = order.status === 'SUCCESS' || order.status === 'COMPLETED';
                      const isPending = order.status === 'PENDING';

                      return (
                        <tr key={order.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                          <td className="px-6 py-4 whitespace-nowrap font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                            #{order.orderCode}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <Avatar
                                src={order.avatarUrl || undefined}
                                name={order.fullName}
                                size="sm"
                                className="w-8 h-8 rounded-full"
                              />
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white text-xs">
                                  {order.fullName}
                                </div>
                                <div className="text-[11px] text-slate-400">@{order.username}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-700 dark:text-slate-300">
                            {order.packageType === 'ONE_MONTH' ? 'Gói 1 tháng (30 ngày)' : order.packageType}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            {formatVnd(order.amount)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-400 font-medium">
                            <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold text-[11px]">
                              {order.paymentMethod || 'VNPAY'}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400 font-mono">
                            <div>GD: {order.transactionNo || '—'}</div>
                            <div className="text-[10px] text-slate-400">NH: {order.bankCode || '—'}</div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {isSuccess ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Thành công
                              </span>
                            ) : isPending ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                                <Clock className="w-3.5 h-3.5" />
                                Chờ xử lý
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                                <XCircle className="w-3.5 h-3.5" />
                                Thất bại
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-xs text-slate-500 dark:text-slate-400">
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
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm">
                <div className="text-slate-500">
                  Trang {paymentPage + 1} / {paymentsData.totalPages} ({paymentsData.totalElements} giao dịch)
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={paymentPage <= 0}
                    onClick={() => setPaymentPage((p) => Math.max(0, p - 1))}
                  >
                    Trang trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={paymentsData.last}
                    onClick={() => setPaymentPage((p) => p + 1)}
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ================= MODAL 1: THÔNG TIN TÀI KHOẢN NGƯỜI DÙNG ================= */}
      {selectedUserForDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-scale-in">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UserIcon className="w-4 h-4 text-indigo-500" />
                Thông tin Tài khoản Người dùng
              </h3>
              <button
                onClick={() => setSelectedUserForDetails(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6">
              <div className="flex items-center gap-4">
                <Avatar
                  src={selectedUserForDetails.avatarUrl || undefined}
                  name={selectedUserForDetails.fullName}
                  size="lg"
                  className="w-16 h-16 rounded-full ring-4 ring-indigo-50 dark:ring-indigo-950/40"
                />
                <div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    {selectedUserForDetails.fullName}
                    {selectedUserForDetails.isVerified && <VerifiedBadge size="sm" />}
                  </div>
                  <div className="text-sm text-slate-500">@{selectedUserForDetails.username}</div>
                  <div className="flex items-center gap-2 mt-2">
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                        selectedUserForDetails.role === 'ROLE_ADMIN'
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {selectedUserForDetails.role === 'ROLE_ADMIN' ? 'Quản trị viên' : 'Người dùng'}
                    </span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                        selectedUserForDetails.isActive
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400'
                      }`}
                    >
                      {selectedUserForDetails.isActive ? 'Đang hoạt động' : 'Đã bị khóa'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-4 space-y-3 text-xs">
                <div className="flex justify-between items-center py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-slate-400">User ID:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200 font-semibold select-all">
                    {selectedUserForDetails.userId}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-slate-400">Tích xanh VIP:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedUserForDetails.isVerified ? 'Đã kích hoạt' : 'Chưa kích hoạt'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-slate-400">Giới tính:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedUserForDetails.gender === 'MALE'
                      ? 'Nam'
                      : selectedUserForDetails.gender === 'FEMALE'
                      ? 'Nữ'
                      : selectedUserForDetails.gender || 'Chưa cập nhật'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-slate-400">Ngày sinh:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedUserForDetails.dob || 'Chưa cập nhật'}
                  </span>
                </div>
                <div className="py-1">
                  <span className="text-slate-400 block mb-1">Tiểu sử (Bio):</span>
                  <p className="text-slate-700 dark:text-slate-300 italic">
                    {selectedUserForDetails.bio || 'Chưa có tiểu sử.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const target = {
                    userId: selectedUserForDetails.userId,
                    username: selectedUserForDetails.username,
                    fullName: selectedUserForDetails.fullName,
                  };
                  setSelectedUserForDetails(null);
                  handleOpenWarning(target);
                }}
                className="gap-1.5 text-xs text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800 hover:bg-amber-50"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Gửi cảnh báo
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedUserForDetails(null)}
                  className="text-xs"
                >
                  Đóng
                </Button>
                {currentUser?.userId !== selectedUserForDetails.userId && (
                  <Button
                    variant={selectedUserForDetails.isActive ? 'danger' : 'primary'}
                    size="sm"
                    disabled={statusMutation.isPending}
                    onClick={() => {
                      statusMutation.mutate({
                        userId: selectedUserForDetails.userId,
                        active: !selectedUserForDetails.isActive,
                      });
                    }}
                    className="text-xs gap-1.5"
                  >
                    {selectedUserForDetails.isActive ? (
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
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 2: CHI TIẾT BÀI VIẾT & XÓA BÌNH LUẬN ================= */}
      {selectedPostForComments && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-scale-in">
            {/* Header Modal */}
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 flex-shrink-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-500" />
                Chi tiết Bài viết & Kiểm duyệt Bình luận
              </h3>
              <button
                onClick={() => setSelectedPostForComments(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content bài viết (Scrollable) */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Tác giả & Thời gian */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Avatar
                      src={selectedPostForComments.author?.avatarUrl || undefined}
                      name={selectedPostForComments.author?.displayName || 'Tác giả'}
                      size="md"
                      className="w-10 h-10 rounded-full"
                    />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 text-sm">
                        {selectedPostForComments.author?.displayName ||
                          selectedPostForComments.author?.fullName ||
                          'Người dùng'}
                        {selectedPostForComments.author?.isVerified && <VerifiedBadge size="sm" />}
                      </div>
                      <div className="text-xs text-slate-400 flex items-center gap-2">
                        <span>@{selectedPostForComments.author?.username}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(selectedPostForComments.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <Button
                    variant="danger"
                    size="sm"
                    disabled={deletePostMutation.isPending}
                    onClick={() => {
                      if (window.confirm('Bạn có chắc chắn muốn XÓA bài viết này khỏi hệ thống không?')) {
                        deletePostMutation.mutate(selectedPostForComments.id);
                      }
                    }}
                    className="gap-1.5 text-xs flex-shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa bài viết
                  </Button>
                </div>

                {/* Nội dung bài viết */}
                <p className="text-sm text-slate-800 dark:text-slate-200 mt-3 whitespace-pre-wrap">
                  {selectedPostForComments.content || <span className="italic text-slate-400">(Bài viết chỉ có media)</span>}
                </p>

                {/* Media bài viết */}
                {selectedPostForComments.mediaUrls && selectedPostForComments.mediaUrls.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
                    {selectedPostForComments.mediaUrls.map((url, idx) => (
                      <a
                        key={idx}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="block rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 aspect-video group"
                      >
                        <img
                          src={url}
                          alt={`Media ${idx + 1}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Danh sách bình luận */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-indigo-500" />
                    Bình luận ({totalCommentsCount})
                  </h4>
                  <span className="text-xs text-slate-400">Gồm bình luận gốc và các phản hồi con</span>
                </div>

                {postCommentsLoading ? (
                  <div className="p-8 text-center text-xs text-slate-500">Đang tải bình luận...</div>
                ) : commentsList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/20 rounded-xl">
                    Chưa có bình luận nào trên bài viết này.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {commentsList.map((cmt) => (
                      <div key={cmt.id} className="space-y-2">
                        {/* Bình luận gốc (Cha) */}
                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-700/50 flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 flex-1 min-w-0">
                            <Avatar
                              src={cmt.author?.avatarUrl || undefined}
                              name={cmt.author?.displayName || 'Người dùng'}
                              size="sm"
                              className="w-8 h-8 rounded-full flex-shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                  {cmt.author?.displayName || cmt.author?.fullName || 'Người dùng'}
                                </span>
                                {cmt.author?.isVerified && <VerifiedBadge size="sm" />}
                                <span className="text-[11px] text-slate-400">@{cmt.author?.username}</span>
                                <span className="text-slate-300 dark:text-slate-700">•</span>
                                <span className="text-[10px] text-slate-400">
                                  {new Date(cmt.createdAt).toLocaleString('vi-VN')}
                                </span>
                                {cmt.replies && cmt.replies.length > 0 && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-semibold border border-indigo-200 dark:border-indigo-800">
                                    {cmt.replies.length} phản hồi
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 whitespace-pre-wrap">
                                {cmt.content}
                              </p>
                            </div>
                          </div>

                          {/* Thao tác bình luận cha */}
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              onClick={() =>
                                handleOpenWarning({
                                  userId: cmt.author?.userId || cmt.author?.id || cmt.authorId || cmt.userId || '',
                                  username: cmt.author?.username || 'user',
                                  fullName: cmt.author?.displayName || cmt.author?.fullName || 'Người dùng',
                                })
                              }
                              title="Cảnh báo người bình luận"
                              className="p-1.5 text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-lg transition-colors cursor-pointer"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                if (window.confirm('Bạn có chắc muốn xóa bình luận này (và các phản hồi con nếu có) không?')) {
                                  deleteCommentMutation.mutate({
                                    postId: selectedPostForComments.id,
                                    commentId: cmt.id,
                                  });
                                }
                              }}
                              title="Xóa bình luận"
                              disabled={deleteCommentMutation.isPending}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Danh sách phản hồi con (Replies) */}
                        {cmt.replies && cmt.replies.length > 0 && (
                          <div className="ml-6 sm:ml-8 pl-3 border-l-2 border-indigo-200 dark:border-indigo-900/60 space-y-2">
                            {cmt.replies.map((reply) => (
                              <div
                                key={reply.id}
                                className="p-3 rounded-xl bg-slate-100/70 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex items-start justify-between gap-3"
                              >
                                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                                  <CornerDownRight className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-1" />
                                  <Avatar
                                    src={reply.author?.avatarUrl || undefined}
                                    name={reply.author?.displayName || 'Người dùng'}
                                    size="sm"
                                    className="w-7 h-7 rounded-full flex-shrink-0"
                                  />
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                        {reply.author?.displayName || reply.author?.fullName || 'Người dùng'}
                                      </span>
                                      {reply.author?.isVerified && <VerifiedBadge size="sm" />}
                                      <span className="text-[11px] text-slate-400">@{reply.author?.username}</span>
                                      <span className="text-slate-300 dark:text-slate-700">•</span>
                                      <span className="text-[10px] text-slate-400">
                                        {new Date(reply.createdAt).toLocaleString('vi-VN')}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 whitespace-pre-wrap">
                                      {reply.content}
                                    </p>
                                  </div>
                                </div>

                                {/* Thao tác bình luận con */}
                                <div className="flex items-center gap-1 flex-shrink-0">
                                  <button
                                    onClick={() =>
                                      handleOpenWarning({
                                        userId: reply.author?.userId || reply.author?.id || reply.authorId || reply.userId || '',
                                        username: reply.author?.username || 'user',
                                        fullName: reply.author?.displayName || reply.author?.fullName || 'Người dùng',
                                      })
                                    }
                                    title="Cảnh báo người trả lời"
                                    className="p-1.5 text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (window.confirm('Bạn có chắc muốn xóa phản hồi bình luận này không?')) {
                                        deleteCommentMutation.mutate({
                                          postId: selectedPostForComments.id,
                                          commentId: reply.id,
                                        });
                                      }
                                    }}
                                    title="Xóa phản hồi"
                                    disabled={deleteCommentMutation.isPending}
                                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedPostForComments(null)}
                className="text-xs"
              >
                Đóng
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 3: GỬI CẢNH BÁO TỚI NGƯỜI DÙNG (NẰM TRÊN CÙNG VỚI Z-INDEX CAO) ================= */}
      {warningTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-scale-in">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Gửi Cảnh báo Vi phạm
              </h3>
              <button
                onClick={() => setWarningTarget(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSendWarning} className="p-6 space-y-4">
              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200/60 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300">
                Cảnh báo sẽ được gửi trực tiếp qua hệ thống thông báo thời gian thực đến người dùng{' '}
                <strong>{warningTarget.fullName}</strong> (@{warningTarget.username}).
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Lý do cảnh báo vi phạm:
                </label>
                <textarea
                  value={warningReason}
                  onChange={(e) => setWarningReason(e.target.value)}
                  placeholder="Ví dụ: Bài viết hoặc bình luận của bạn chứa nội dung spam, ngôn từ kích động thù địch vi phạm quy chuẩn cộng đồng..."
                  rows={4}
                  required
                  className="w-full p-3 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Các mẫu lý do nhanh */}
              <div>
                <div className="text-[11px] font-semibold text-slate-400 mb-1.5">Mẫu lý do nhanh:</div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Spam hoặc quảng cáo không phép',
                    'Ngôn từ thù địch, xúc phạm thành viên khác',
                    'Đăng tải hình ảnh / video không phù hợp',
                    'Giả mạo danh tính người khác',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setWarningReason(preset)}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={() => setWarningTarget(null)}
                  className="text-xs"
                >
                  Hủy
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  type="submit"
                  disabled={warnUserMutation.isPending || !warningReason.trim()}
                  className="text-xs gap-1.5 bg-amber-600 hover:bg-amber-700 border-none text-white cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {warnUserMutation.isPending ? 'Đang gửi...' : 'Gửi cảnh báo'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboardPage;
