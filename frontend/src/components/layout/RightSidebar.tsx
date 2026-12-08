import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { UserPlus, Check, X, MessageCircle } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { friendApi } from '@/features/friendship/api/friendApi';
import { MutualFriendsHover } from '@/features/friendship/components/MutualFriendsHover';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { useChatStore } from '@/features/chat/stores/useChatStore';
import { FriendResponse } from '@/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export const RightSidebar: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuthStore();
  const { openChat } = useChatStore();

  // Pending Friend Requests (incoming)
  const { data: pendingData } = useQuery({
    queryKey: ['friends', 'pending'],
    queryFn: () => friendApi.getPendingRequests(0, 5),
    enabled: isAuthenticated,
  });

  // Friend Suggestions
  const { data: suggestions = [] } = useQuery({
    queryKey: ['friends', 'suggestions'],
    queryFn: () => friendApi.getSuggestions(),
    enabled: isAuthenticated,
  });

  // Friends list (Contacts)
  const { data: friendsData } = useQuery({
    queryKey: ['friends', 'list'],
    queryFn: () => friendApi.getFriends(0, 10),
    enabled: isAuthenticated,
  });

  const acceptMutation = useMutation({
    mutationFn: (requesterId: string) => friendApi.acceptRequest(requesterId),
    onSuccess: () => {
      toast.success('Đã chấp nhận lời mời kết bạn!');
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['friends', 'pending-count'] });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (requesterId: string) => friendApi.rejectRequest(requesterId),
    onSuccess: () => {
      toast.info('Đã từ chối lời mời kết bạn');
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['friends', 'pending-count'] });
    },
  });

  const sendRequestMutation = useMutation({
    mutationFn: (receiverId: string) => friendApi.sendRequest(receiverId),
    onSuccess: () => {
      toast.success('Đã gửi lời mời kết bạn!');
      queryClient.invalidateQueries({ queryKey: ['friends'] });
    },
  });

  const pendingRequests = pendingData?.content || [];
  const totalPendingCount = pendingData?.totalElements ?? pendingRequests.length;
  const visiblePendingRequests = pendingRequests.slice(0, 1);
  const contacts = friendsData?.content || [];

  if (!isAuthenticated) return null;

  return (
    <aside className="w-72 xl:w-80 hidden lg:block shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto py-5 pl-2 space-y-4">
      {/* Pending Requests Card */}
      <AnimatePresence initial={false}>
        {pendingRequests.length > 0 && (
          <m.div
            key="pending-requests-card"
            layout
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="p-4 rounded-2xl bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark shadow-card space-y-3 overflow-hidden"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB]">
                Lời mời kết bạn ({totalPendingCount})
              </h3>
              <button
                type="button"
                onClick={() => navigate('/friends')}
                className="text-xs font-semibold text-orbi-primary hover:underline cursor-pointer"
              >
                Xem tất cả
              </button>
            </div>

            <div className="space-y-3">
              <AnimatePresence mode="popLayout" initial={false}>
                {visiblePendingRequests.map((req: FriendResponse) => {
                  const isVerified = Boolean(req.friend.isVerified);
                  return (
                    <m.div
                      key={req.friendshipId}
                      layout
                      initial={{ opacity: 0, x: 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -24 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-2.5 pt-2 first:pt-0 border-t first:border-t-0 border-divider-light/60 dark:border-divider-dark"
                    >
                      <div
                        onClick={() => navigate(`/profile/${req.friend.username || req.friend.id}`)}
                        className="flex items-center gap-3 cursor-pointer group"
                      >
                        <Avatar src={req.friend.avatarUrl} name={req.friend.fullName} size="md" isVerified={isVerified} />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-sm text-orbi-ink dark:text-[#F5F1EB] truncate group-hover:text-orbi-primary transition-colors flex items-center gap-1">
                            <span className={cn('truncate', isVerified && 'font-bold')}>
                              {req.friend.fullName}
                            </span>
                            {isVerified && <VerifiedBadge isVerified={true} size="xs" />}
                          </p>
                          <div onClick={(e) => e.stopPropagation()} className="text-xs text-orbi-muted dark:text-[#9A9086]">
                            <MutualFriendsHover
                              targetUserId={req.friend.id}
                              targetUsername={req.friend.username}
                              initialCount={req.mutualFriendsCount}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <m.button
                          whileTap={{ scale: 0.96 }}
                          onClick={() => acceptMutation.mutate(req.friend.id)}
                          className="flex-1 py-1.5 px-3 rounded-full bg-orbi-primary hover:bg-orbi-primary-hover text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Xác nhận
                        </m.button>
                        <m.button
                          whileTap={{ scale: 0.96 }}
                          onClick={() => rejectMutation.mutate(req.friend.id)}
                          className="flex-1 py-1.5 px-3 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light/80 dark:border-divider-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#E7E3D9] text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          Xóa
                        </m.button>
                      </div>
                    </m.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Friend Suggestions Card */}
      {suggestions.length > 0 && (
        <div className="p-4 rounded-2xl bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB]">
              Gợi ý kết bạn
            </h3>
          </div>

          <div className="space-y-2.5">
            {suggestions.slice(0, 3).map((sug: FriendResponse) => {
              const isVerified = Boolean(sug.friend.isVerified);
              return (
                <div
                  key={sug.friend.id}
                  className="flex items-center justify-between gap-2 py-1"
                >
                  <div
                    onClick={() => navigate(`/profile/${sug.friend.username || sug.friend.id}`)}
                    className="flex items-center gap-2.5 min-w-0 cursor-pointer group flex-1"
                  >
                    <Avatar src={sug.friend.avatarUrl} name={sug.friend.fullName} size="sm" isVerified={isVerified} />
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-orbi-ink dark:text-[#F5F1EB] truncate group-hover:text-orbi-primary transition-colors flex items-center gap-1">
                        <span className={cn('truncate', isVerified && 'font-bold')}>
                          {sug.friend.fullName}
                        </span>
                        {isVerified && <VerifiedBadge isVerified={true} size="xs" />}
                      </p>
                      <div onClick={(e) => e.stopPropagation()} className="text-caption text-orbi-muted dark:text-[#9A9086]">
                        <MutualFriendsHover
                          targetUserId={sug.friend.id}
                          targetUsername={sug.friend.username}
                          initialCount={sug.mutualFriendsCount}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => sendRequestMutation.mutate(sug.friend.id)}
                    className="px-3 py-1.5 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] hover:bg-[#3C6753] text-[#1E4634] dark:text-[#A9D7BE] hover:text-white text-xs font-semibold flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                  >
                    <UserPlus className="w-3 h-3" />
                    Kết bạn
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Online Contacts Card */}
      <div className="p-4 rounded-2xl bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark shadow-card space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB]">
            Người liên hệ
          </h3>
          <span className="font-mono text-[11px] text-orbi-muted dark:text-[#9A9086]">
            {contacts.length} bạn bè
          </span>
        </div>

        <div className="space-y-1">
          {contacts.map((c: FriendResponse) => (
            <div
              key={c.friendshipId}
              onClick={() => navigate(`/profile/${c.friend.username || c.friend.id}`)}
              className="flex items-center gap-3 p-1.5 -mx-1.5 rounded-xl hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark transition-colors cursor-pointer group"
            >
              <Avatar
                src={c.friend.avatarUrl}
                name={c.friend.fullName}
                size="sm"
                isOnline
                isVerified={c.friend.isVerified}
              />
              <span className="text-xs font-semibold text-orbi-ink dark:text-[#E7E3D9] truncate group-hover:text-orbi-primary transition-colors flex items-center gap-1 flex-1 min-w-0">
                <span className="truncate">{c.friend.fullName}</span>
                <VerifiedBadge isVerified={c.friend.isVerified} size="xs" />
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openChat({
                    userId: c.friend.id,
                    fullName: c.friend.fullName || c.friend.username || 'Người dùng',
                    avatarUrl: c.friend.avatarUrl ?? undefined,
                  });
                }}
                className="opacity-0 group-hover:opacity-100 p-1.5 rounded-full text-orbi-muted hover:text-orbi-primary hover:bg-orbi-primary/10 transition-all shrink-0 cursor-pointer"
                title={`Nhắn tin cho ${c.friend.fullName}`}
              >
                <MessageCircle className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};
