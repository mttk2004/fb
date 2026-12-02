import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
  const contacts = friendsData?.content || [];

  if (!isAuthenticated) return null;

  return (
    <aside className="w-68 xl:w-80 hidden lg:block shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto p-3 space-y-5">
      {/* Pending Requests Widget */}
      {pendingRequests.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Lời mời kết bạn ({pendingRequests.length})</span>
          </div>

          <div className="space-y-2.5">
            {pendingRequests.map((req: FriendResponse) => {
              const isVerified = Boolean(req.friend.isVerified);
              return (
                <div
                  key={req.friendshipId}
                  className="p-3 rounded-xl bg-surface-light dark:bg-surface-dark border border-divider-light/60 dark:border-divider-dark space-y-2 shadow-card"
                >
                  <div
                    onClick={() => navigate(`/profile/${req.friend.username || req.friend.id}`)}
                    className="flex items-center gap-3 cursor-pointer group"
                  >
                    <Avatar src={req.friend.avatarUrl} name={req.friend.fullName} size="md" isVerified={isVerified} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate group-hover:underline flex items-center gap-1">
                        <span className={cn('truncate', isVerified && 'font-bold text-slate-900 dark:text-white')}>
                          {req.friend.fullName}
                        </span>
                        {isVerified && <VerifiedBadge isVerified={true} size="xs" />}
                      </p>
                      <div onClick={(e) => e.stopPropagation()} className="text-xs">
                        <MutualFriendsHover
                          targetUserId={req.friend.id}
                          targetUsername={req.friend.username}
                          initialCount={req.mutualFriendsCount}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => acceptMutation.mutate(req.friend.id)}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-fb-primary hover:bg-fb-primary-hover text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Xác nhận
                    </button>
                    <button
                      onClick={() => rejectMutation.mutate(req.friend.id)}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      Xóa
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Friend Suggestions */}
      {suggestions.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Những người bạn có thể biết</span>
          </div>

          <div className="space-y-2">
            {suggestions.slice(0, 3).map((sug: FriendResponse) => {
              const isVerified = Boolean(sug.friend.isVerified);
              return (
                <div
                  key={sug.friend.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors"
                >
                  <div
                    onClick={() => navigate(`/profile/${sug.friend.username || sug.friend.id}`)}
                    className="flex items-center gap-2.5 min-w-0 cursor-pointer group flex-1"
                  >
                    <Avatar src={sug.friend.avatarUrl} name={sug.friend.fullName} size="sm" isVerified={isVerified} />
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-slate-900 dark:text-slate-100 truncate group-hover:underline flex items-center gap-1">
                        <span className={cn('truncate', isVerified && 'font-bold text-slate-900 dark:text-white')}>
                          {sug.friend.fullName}
                        </span>
                        {isVerified && <VerifiedBadge isVerified={true} size="xs" />}
                      </p>
                      <div onClick={(e) => e.stopPropagation()} className="text-caption">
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
                    className="px-2.5 py-1 rounded-md bg-fb-primary/10 hover:bg-fb-primary text-fb-primary hover:text-white text-xs font-medium flex items-center gap-1 transition-colors shrink-0"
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

      {/* Online Contacts list */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
          <span>Người liên hệ ({contacts.length})</span>
        </div>

        <div className="space-y-1">
          {contacts.map((c: FriendResponse) => (
            <div
              key={c.friendshipId}
              onClick={() => navigate(`/profile/${c.friend.username || c.friend.id}`)}
              className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors cursor-pointer group"
            >
              <Avatar
                src={c.friend.avatarUrl}
                name={c.friend.fullName}
                size="sm"
                isOnline
                isVerified={c.friend.isVerified}
              />
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate group-hover:underline flex items-center gap-1 flex-1 min-w-0">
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
                className="opacity-0 group-hover:opacity-100 p-1.5 rounded-full text-slate-400 hover:text-fb-primary hover:bg-fb-primary/10 transition-all shrink-0"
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
