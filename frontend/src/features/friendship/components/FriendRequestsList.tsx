import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Users, UserPlus, Check, X, UserMinus } from 'lucide-react';
import { friendApi } from '@/features/friendship/api/friendApi';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { MutualFriendsHover } from '@/features/friendship/components/MutualFriendsHover';
import { FriendResponse } from '@/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const isUuid = (val?: string) =>
  val ? /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(val) : false;

export const FriendRequestsList: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<'friends' | 'pending' | 'sent' | 'suggestions'>('pending');

  // Friends List
  const { data: friendsData } = useQuery({
    queryKey: ['friends', 'list'],
    queryFn: () => friendApi.getFriends(0, 20),
  });

  // Pending requests (received)
  const { data: pendingData } = useQuery({
    queryKey: ['friends', 'pending'],
    queryFn: () => friendApi.getPendingRequests(0, 20),
  });

  // Sent requests
  const { data: sentData } = useQuery({
    queryKey: ['friends', 'sent'],
    queryFn: () => friendApi.getSentRequests(0, 20),
  });

  // Suggestions
  const { data: suggestions = [] } = useQuery({
    queryKey: ['friends', 'suggestions'],
    queryFn: () => friendApi.getSuggestions(),
  });


  const acceptMutation = useMutation({
    mutationFn: (requesterId: string) => friendApi.acceptRequest(requesterId),
    onSuccess: () => {
      toast.success('Đã chấp nhận lời mời kết bạn');
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['friends', 'pending-count'] });
      queryClient.invalidateQueries({ queryKey: ['friendship-status'] });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (requesterId: string) => friendApi.rejectRequest(requesterId),
    onSuccess: () => {
      toast.info('Đã từ chối lời mời');
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['friends', 'pending-count'] });
      queryClient.invalidateQueries({ queryKey: ['friendship-status'] });
    },
  });

  const cancelSentMutation = useMutation({
    mutationFn: (receiverId: string) => friendApi.cancelRequest(receiverId),
    onSuccess: () => {
      toast.info('Đã thu hồi lời mời kết bạn');
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['friendship-status'] });
    },
    onError: () => toast.error('Không thể thu hồi lời mời kết bạn'),
  });

  const sendRequestMutation = useMutation({
    mutationFn: (receiverId: string) => friendApi.sendRequest(receiverId),
    onSuccess: () => {
      toast.success('Đã gửi lời mời kết bạn');
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['friendship-status'] });
    },
  });

  const unfriendMutation = useMutation({
    mutationFn: (friendId: string) => friendApi.unfriend(friendId),
    onSuccess: () => {
      toast.info('Đã hủy kết bạn');
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['friendship-status'] });
    },
  });

  const friends = friendsData?.content || [];
  const pendingRequests = pendingData?.content || [];
  const sentRequests = sentData?.content || [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-orbi-ink dark:text-[#F5F1EB]">
          Bạn bè &amp; Vòng kết nối
        </h1>
        <p className="text-xs sm:text-sm text-orbi-muted dark:text-[#B5ABA1]">
          Quản lý lời mời kết bạn, danh sách bạn bè, lời mời đã gửi và gợi ý kết nối.
        </p>
      </div>

      {/* Sub tabs (Orbi pill tabs) */}
      <div className="flex items-center gap-2 pb-3 border-b border-divider-light dark:border-divider-dark flex-wrap">
        <button
          onClick={() => setSubTab('pending')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors flex items-center gap-2 cursor-pointer ${
            subTab === 'pending'
              ? 'bg-orbi-primary text-white shadow-xs'
              : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
          }`}
        >
          <span>Lời mời kết bạn</span>
          {pendingRequests.length > 0 && (
            <span
              className={`font-mono text-[11px] font-bold ${
                subTab === 'pending' ? 'text-white/90' : 'text-orbi-primary'
              }`}
            >
              {pendingRequests.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setSubTab('friends')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors flex items-center gap-2 cursor-pointer ${
            subTab === 'friends'
              ? 'bg-orbi-primary text-white shadow-xs'
              : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
          }`}
        >
          <span>Tất cả bạn bè</span>
          <span className="font-mono text-[11px] opacity-80">{friends.length}</span>
        </button>

        <button
          onClick={() => setSubTab('sent')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors flex items-center gap-2 cursor-pointer ${
            subTab === 'sent'
              ? 'bg-orbi-primary text-white shadow-xs'
              : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
          }`}
        >
          <span>Đã gửi</span>
          <span className="font-mono text-[11px] opacity-80">{sentRequests.length}</span>
        </button>

        <button
          onClick={() => setSubTab('suggestions')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors flex items-center gap-2 cursor-pointer ${
            subTab === 'suggestions'
              ? 'bg-orbi-primary text-white shadow-xs'
              : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
          }`}
        >
          <span>Gợi ý</span>
          <span className="font-mono text-[11px] opacity-80">{suggestions.length}</span>
        </button>
      </div>

      {/* Pending Requests View */}
      {subTab === 'pending' && (
        <div className="space-y-3">
          {pendingRequests.length === 0 ? (
            <div className="p-10 text-center bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark text-orbi-muted dark:text-[#9A9086] text-xs shadow-card">
              <Users className="w-10 h-10 mx-auto text-orbi-muted/40 mb-2" />
              Không có lời mời kết bạn nào đang chờ duyệt.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {pendingRequests.map((req: FriendResponse) => {
                const isVerified = Boolean(req.friend.isVerified);
                return (
                  <div
                    key={req.friendshipId}
                    className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark p-5 space-y-4 shadow-card"
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        onClick={() => navigate(`/profile/${req.friend.username || req.friend.id}`)}
                        className="cursor-pointer hover:opacity-90 transition-opacity shrink-0"
                      >
                        <Avatar src={req.friend.avatarUrl} name={req.friend.fullName} size="lg" isVerified={isVerified} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          onClick={() => navigate(`/profile/${req.friend.username || req.friend.id}`)}
                          className="font-display font-bold text-sm text-orbi-ink dark:text-[#F5F1EB] truncate cursor-pointer hover:text-orbi-primary transition-colors flex items-center gap-1"
                        >
                          <span className="truncate">{req.friend.fullName}</span>
                          {isVerified && <VerifiedBadge isVerified={true} size="sm" />}
                        </div>
                        {req.friend.username && !isUuid(req.friend.username) && (
                          <p className="text-xs text-orbi-muted dark:text-[#9A9086] truncate">@{req.friend.username}</p>
                        )}
                        <div className="text-caption mt-1 text-orbi-primary">
                          <MutualFriendsHover
                            targetUserId={req.friend.id}
                            targetUsername={!isUuid(req.friend.username) ? req.friend.username : undefined}
                            initialCount={req.mutualFriendsCount}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-divider-light/60 dark:border-divider-dark flex items-center gap-2.5">
                      <button
                        onClick={() => acceptMutation.mutate(req.friend.id)}
                        className="flex-1 py-2 rounded-full bg-orbi-primary hover:bg-orbi-primary-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Xác nhận
                      </button>
                      <button
                        onClick={() => rejectMutation.mutate(req.friend.id)}
                        className="flex-1 py-2 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light/80 dark:border-divider-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#E7E3D9] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Xóa
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sent Friend Requests View */}
      {subTab === 'sent' && (
        <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark p-5 shadow-card">
          <h3 className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB] mb-4 flex items-center gap-2">
            <Users className="w-4 h-4 text-orbi-primary" />
            Lời mời kết bạn đã gửi ({sentRequests.length})
          </h3>

          {sentRequests.length === 0 ? (
            <div className="py-12 text-center text-orbi-muted dark:text-[#9A9086]">
              <Users className="w-12 h-12 mx-auto text-orbi-muted/40 mb-2" />
              <p className="text-sm font-medium">Bạn chưa gửi lời mời kết bạn nào</p>
            </div>
          ) : (
            <div className="divide-y divide-divider-light/60 dark:divide-divider-dark">
              {sentRequests.map((req) => {
                const isVerified = Boolean(req.friend.isVerified);
                return (
                  <div
                    key={req.friend.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div
                      onClick={() => navigate(`/profile/${req.friend.username || req.friend.id}`)}
                      className="flex items-center gap-3 cursor-pointer group min-w-0 flex-1"
                    >
                      <Avatar src={req.friend.avatarUrl} name={req.friend.fullName} size="md" isVerified={isVerified} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-orbi-ink dark:text-[#F5F1EB] truncate group-hover:text-orbi-primary transition-colors flex items-center gap-1">
                          <span className={cn('truncate', isVerified && 'font-bold')}>
                            {req.friend.fullName}
                          </span>
                          {isVerified && <VerifiedBadge isVerified={true} size="sm" />}
                        </div>
                        {req.friend.username && (
                          <p className="text-xs text-orbi-muted dark:text-[#9A9086] truncate">@{req.friend.username}</p>
                        )}
                        <div className="text-caption text-orbi-muted mt-0.5">
                          <MutualFriendsHover
                            targetUserId={req.friend.id}
                            targetUsername={!isUuid(req.friend.username) ? req.friend.username : undefined}
                            initialCount={req.mutualFriendsCount}
                          />
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => cancelSentMutation.mutate(req.friend.id)}
                      disabled={cancelSentMutation.isPending}
                      className="px-4 py-1.5 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light/80 dark:border-divider-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#E7E3D9] text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Thu hồi</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Friends List View */}
      {subTab === 'friends' && (
        <div className="space-y-3">
          {friends.length === 0 ? (
            <div className="p-10 text-center bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark text-orbi-muted dark:text-[#9A9086] text-xs shadow-card">
              Bạn chưa có người bạn nào trong danh sách. Hãy xem gợi ý để kết nối!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {friends.map((item: FriendResponse) => {
                const isVerified = Boolean(item.friend.isVerified);
                return (
                  <div
                    key={item.friendshipId}
                    className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark p-4 flex items-center justify-between gap-3 shadow-card"
                  >
                    <div
                      onClick={() => navigate(`/profile/${item.friend.username || item.friend.id}`)}
                      className="flex items-center gap-3 min-w-0 cursor-pointer group"
                    >
                      <Avatar src={item.friend.avatarUrl} name={item.friend.fullName} size="md" isOnline isVerified={isVerified} />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-orbi-ink dark:text-[#F5F1EB] truncate group-hover:text-orbi-primary transition-colors flex items-center gap-1">
                          <span className={cn('truncate', isVerified && 'font-bold')}>
                            {item.friend.fullName}
                          </span>
                          {isVerified && <VerifiedBadge isVerified={true} size="sm" />}
                        </div>
                        {item.friend.username && !isUuid(item.friend.username) && (
                          <p className="text-xs text-orbi-muted dark:text-[#9A9086] truncate">@{item.friend.username}</p>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => unfriendMutation.mutate(item.friend.id)}
                      className="p-2 rounded-full text-orbi-muted hover:text-[#93000A] hover:bg-[#FFDAD6]/60 dark:hover:bg-rose-950/30 text-xs font-medium transition-colors cursor-pointer"
                      title="Hủy kết bạn"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Suggestions View */}
      {subTab === 'suggestions' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {suggestions.map((sug: FriendResponse) => {
            const isVerified = Boolean(sug.friend.isVerified);
            return (
              <div
                key={sug.friend.id}
                className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark p-4 flex items-center justify-between gap-3 shadow-card"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    onClick={() => navigate(`/profile/${sug.friend.username || sug.friend.id}`)}
                    className="cursor-pointer hover:opacity-90 transition-opacity shrink-0"
                  >
                    <Avatar src={sug.friend.avatarUrl} name={sug.friend.fullName} size="md" isVerified={isVerified} />
                  </div>
                  <div className="min-w-0">
                    <div
                      onClick={() => navigate(`/profile/${sug.friend.username || sug.friend.id}`)}
                      className="font-semibold text-sm text-orbi-ink dark:text-[#F5F1EB] truncate cursor-pointer hover:text-orbi-primary transition-colors flex items-center gap-1"
                    >
                      <span className={cn('truncate', isVerified && 'font-bold')}>
                        {sug.friend.fullName}
                      </span>
                      {isVerified && <VerifiedBadge isVerified={true} size="sm" />}
                    </div>
                    <div className="text-xs text-orbi-muted dark:text-[#9A9086]">
                      <MutualFriendsHover
                        targetUserId={sug.friend.id}
                        targetUsername={!isUuid(sug.friend.username) ? sug.friend.username : undefined}
                        initialCount={sug.mutualFriendsCount}
                        placement="top"
                      />
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => sendRequestMutation.mutate(sug.friend.id)}
                  className="px-3.5 py-1.5 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] hover:bg-[#3C6753] text-[#1E4634] dark:text-[#A9D7BE] hover:text-white text-xs font-semibold flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Thêm bạn
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
