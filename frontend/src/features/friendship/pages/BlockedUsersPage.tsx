import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShieldAlert,
  Unlock,
  ArrowLeft,
  Search,
  X,
  ShieldCheck,
  Info,
  Users,
} from 'lucide-react';
import { friendApi } from '@/features/friendship/api/friendApi';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { FriendResponse } from '@/types';
import { toast } from 'sonner';

export const BlockedUsersPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [unblockingUserId, setUnblockingUserId] = useState<string | null>(null);

  // Fetch blocked users
  const { data: blockedData, isLoading } = useQuery({
    queryKey: ['friends', 'blocked'],
    queryFn: () => friendApi.getBlockedUsers(0, 50),
  });

  const unblockMutation = useMutation({
    mutationFn: (targetUserId: string) => friendApi.unblockUser(targetUserId),
    onMutate: (targetUserId) => {
      setUnblockingUserId(targetUserId);
    },
    onSuccess: (_, targetUserId) => {
      toast.success('Đã bỏ chặn người dùng thành công');
      queryClient.invalidateQueries({ queryKey: ['friends', 'blocked'] });
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['friendship-status'] });
      setUnblockingUserId(null);
    },
    onError: () => {
      toast.error('Không thể bỏ chặn người dùng. Vui lòng thử lại sau.');
      setUnblockingUserId(null);
    },
  });

  const rawBlockedUsers: FriendResponse[] = blockedData?.content || [];

  // Filter blocked users by search query
  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return rawBlockedUsers;
    const query = searchQuery.trim().toLowerCase();
    return rawBlockedUsers.filter((item) => {
      const name = (item.friend.displayName || item.friend.fullName || '').toLowerCase();
      const username = (item.friend.username || '').toLowerCase();
      return name.includes(query) || username.includes(query);
    });
  }, [rawBlockedUsers, searchQuery]);

  return (
    <div className="max-w-2xl mx-auto w-full space-y-4 py-2 sm:py-4 px-2 sm:px-0">
      {/* Top Header & Breadcrumbs */}
      <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-4 shadow-card">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
            title="Quay lại"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <h1 className="text-title font-bold text-slate-900 dark:text-slate-100">
                Quản lý chặn
              </h1>
            </div>
            <p className="text-caption text-slate-500 mt-0.5">
              Cài đặt & Quyền riêng tư · Danh sách người dùng đã chặn
            </p>
          </div>
        </div>

        {/* Facebook-style Informative Banner */}
        <div className="mt-4 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-900/40 text-xs text-blue-950 dark:text-blue-200 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-fb-primary shrink-0 mt-0.5" />
          <div className="space-y-1 leading-relaxed">
            <p className="font-semibold text-blue-900 dark:text-blue-100">
              Cách tính năng chặn hoạt động trên Facebook Mini:
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              Khi bạn chặn ai đó, người đó sẽ không thể xem bài viết trên dòng thời gian, gửi tin nhắn chat hoặc gửi lời mời kết bạn cho bạn. Người bị chặn sẽ <strong>không nhận được thông báo</strong> về việc bạn đã chặn họ.
            </p>
          </div>
        </div>
      </div>

      {/* Main List Section */}
      <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-4 shadow-card space-y-4">
        {/* Search & Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-divider-light/60 dark:border-divider-dark">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Người dùng đã chặn
            </h2>
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {rawBlockedUsers.length}
            </span>
          </div>

          {/* Search Input */}
          {rawBlockedUsers.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm trong danh sách chặn..."
                className="w-full h-8 pl-8 pr-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 border border-transparent focus:border-fb-primary focus:bg-white dark:focus:bg-slate-900 focus:outline-hidden transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Content Body */}
        {isLoading ? (
          <div className="space-y-3 py-2">
            {[1, 2, 3].map((n) => (
              <div key={n} className="flex items-center justify-between p-2">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-10 h-10 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="w-32 h-4" />
                    <Skeleton className="w-20 h-3" />
                  </div>
                </div>
                <Skeleton className="w-20 h-8 rounded-lg" />
              </div>
            ))}
          </div>
        ) : rawBlockedUsers.length === 0 ? (
          /* Empty State */
          <div className="py-12 text-center text-slate-500 space-y-2">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Bạn chưa chặn người dùng nào
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Khi bạn chặn một người dùng trên trang cá nhân của họ, họ sẽ xuất hiện tại danh sách này và bạn có thể mở chặn bất kỳ lúc nào.
            </p>
          </div>
        ) : filteredUsers.length === 0 ? (
          /* Search Empty State */
          <div className="py-8 text-center text-slate-500 text-xs">
            Không tìm thấy người dùng nào phù hợp với từ khóa "{searchQuery}".
          </div>
        ) : (
          /* Blocked List */
          <div className="divide-y divide-divider-light/40 dark:divide-divider-dark/40">
            {filteredUsers.map((item) => {
              const friend = item.friend;
              const isUnblocking = unblockingUserId === friend.id;

              return (
                <div
                  key={friend.id}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 px-2 rounded-xl transition-colors"
                >
                  <div
                    onClick={() => navigate(`/profile/${friend.username || friend.id}`)}
                    className="flex items-center gap-3 cursor-pointer group min-w-0 flex-1"
                  >
                    <Avatar
                      src={friend.avatarUrl}
                      name={friend.displayName || friend.fullName}
                      size="md"
                      isVerified={friend.isVerified}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-fb-primary transition-colors flex items-center gap-1">
                        <span className="truncate">{friend.displayName || friend.fullName}</span>
                        <VerifiedBadge isVerified={friend.isVerified} size="sm" />
                      </div>
                      {friend.username && (
                        <p className="text-xs text-slate-400 truncate">@{friend.username}</p>
                      )}
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => unblockMutation.mutate(friend.id)}
                    isLoading={isUnblocking}
                    leftIcon={<Unlock className="w-3.5 h-3.5 text-amber-500" />}
                    className="text-xs font-semibold shrink-0"
                  >
                    Bỏ chặn
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Helper FAQ / Note Footer */}
      <div className="p-4 rounded-xl bg-surface-light dark:bg-surface-dark border border-divider-light/60 dark:border-divider-dark text-xs text-slate-500 space-y-1.5 shadow-xs">
        <h4 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-slate-400" />
          <span>Lưu ý khi mở chặn:</span>
        </h4>
        <ul className="list-disc pl-5 space-y-1 text-caption text-slate-600 dark:text-slate-400">
          <li>Người đó sẽ có thể xem lại các bài viết và trang cá nhân ở chế độ công khai của bạn.</li>
          <li>Bạn và người đó sẽ không tự động kết bạn lại. Nếu muốn kết bạn, bạn sẽ cần gửi lời mời kết bạn mới.</li>
        </ul>
      </div>
    </div>
  );
};
