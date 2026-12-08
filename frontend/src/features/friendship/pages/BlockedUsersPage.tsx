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
    <div className="max-w-2xl mx-auto w-full space-y-5 pb-8">
      {/* Top Bar & Page Title */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-orbi-ink dark:text-[#F5F1EB] hover:text-orbi-primary transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại</span>
          </button>
          <span className="text-xs font-semibold text-orbi-muted dark:text-[#9A9086]">
            Cài đặt tài khoản
          </span>
        </div>

        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-orbi-ink dark:text-[#F5F1EB]">
            Quyền riêng tư &amp; Bảo mật
          </h1>
          <p className="text-xs sm:text-sm text-orbi-muted dark:text-[#B5ABA1]">
            Quản lý tài khoản bị chặn và cập nhật mật khẩu đăng nhập của bạn.
          </p>
        </div>

        {/* Pill Tabs */}
        <div className="flex items-center gap-2 pb-3 border-b border-divider-light dark:border-divider-dark">
          <button
            type="button"
            className="px-4 py-1.5 rounded-full text-xs font-semibold bg-orbi-primary text-white shadow-xs cursor-pointer"
          >
            Danh sách chặn ({rawBlockedUsers.length})
          </button>
          <button
            type="button"
            onClick={() => navigate('/change-password')}
            className="px-4 py-1.5 rounded-full text-xs font-semibold bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover transition-colors cursor-pointer"
          >
            Đổi mật khẩu
          </button>
        </div>
      </div>

      {/* Calm Sky-Blue Informative Callout (Orbi) */}
      <div className="p-4 rounded-2xl bg-[#D6EFFA]/70 dark:bg-sky-950/40 border border-[#B0DDF0] dark:border-sky-800/60 text-xs text-[#003547] dark:text-sky-100 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#003547] dark:text-sky-300 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Người bị chặn sẽ không thể xem trang cá nhân, gửi tin nhắn trực tiếp hoặc bình luận trên bài viết của bạn. Việc bỏ chặn sẽ khôi phục quyền xem công khai mà không tự động kết bạn lại.
        </p>
      </div>

      {/* Search Filter Pill */}
      {rawBlockedUsers.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-orbi-muted absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm trong danh sách chặn..."
            className="w-full h-10 pl-10 pr-9 rounded-full bg-surface-light dark:bg-surface-dark text-xs sm:text-sm text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/70 border border-divider-light dark:border-divider-dark focus:border-orbi-primary focus:ring-2 focus:ring-orbi-primary/20 focus:outline-hidden transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-orbi-muted hover:text-orbi-ink"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Main List Section */}
      <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark overflow-hidden shadow-card">
        {isLoading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="flex items-center justify-between py-2">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-10 h-10 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="w-32 h-4" />
                    <Skeleton className="w-20 h-3" />
                  </div>
                </div>
                <Skeleton className="w-20 h-8 rounded-full" />
              </div>
            ))}
          </div>
        ) : rawBlockedUsers.length === 0 ? (
          /* Empty State */
          <div className="py-12 px-6 text-center text-orbi-muted dark:text-[#9A9086] space-y-2.5">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#3C6753] dark:text-[#6EC299] flex items-center justify-center">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <h3 className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB]">
              Bạn chưa chặn người dùng nào
            </h3>
            <p className="text-xs max-w-sm mx-auto leading-relaxed">
              Khi bạn chặn một người dùng trên trang cá nhân của họ, họ sẽ xuất hiện tại danh sách này và bạn có thể mở chặn bất kỳ lúc nào.
            </p>
          </div>
        ) : filteredUsers.length === 0 ? (
          /* Search Empty State */
          <div className="py-10 text-center text-orbi-muted text-xs">
            Không tìm thấy người dùng nào phù hợp với từ khóa "{searchQuery}".
          </div>
        ) : (
          /* Blocked List */
          <div className="divide-y divide-divider-light/80 dark:divide-divider-dark">
            {filteredUsers.map((item) => {
              const friend = item.friend;
              const isUnblocking = unblockingUserId === friend.id;

              return (
                <div
                  key={friend.id}
                  className="px-5 py-4 flex items-center justify-between gap-3 hover:bg-orbi-oat/40 dark:hover:bg-orbi-oat-dark/40 transition-colors"
                >
                  <div
                    onClick={() => navigate(`/profile/${friend.username || friend.id}`)}
                    className="flex items-center gap-3.5 cursor-pointer group min-w-0 flex-1"
                  >
                    <Avatar
                      src={friend.avatarUrl}
                      name={friend.displayName || friend.fullName}
                      size="md"
                      isVerified={friend.isVerified}
                    />
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB] truncate group-hover:text-orbi-primary transition-colors flex items-center gap-1">
                        <span className="truncate">{friend.displayName || friend.fullName}</span>
                        <VerifiedBadge isVerified={friend.isVerified} size="sm" />
                      </div>
                      {friend.username && (
                        <p className="text-xs text-orbi-muted dark:text-[#9A9086] truncate">@{friend.username}</p>
                      )}
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => unblockMutation.mutate(friend.id)}
                    isLoading={isUnblocking}
                    leftIcon={<Unlock className="w-3.5 h-3.5 text-orbi-primary" />}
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
    </div>
  );
};
