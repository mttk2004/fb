import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Users, UserPlus, Check, X, UserMinus, ShieldAlert, Unlock } from 'lucide-react';
import { friendApi } from '@/features/friendship/api/friendApi';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { MutualFriendsHover } from '@/features/friendship/components/MutualFriendsHover';
import { FriendResponse } from '@/types';
import { toast } from 'sonner';

const isUuid = (val?: string) =>
  val ? /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(val) : false;

export const FriendRequestsList: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<'friends' | 'pending' | 'sent' | 'suggestions' | 'blocked'>('pending');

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

  // Blocked users
  const { data: blockedData } = useQuery({
    queryKey: ['friends', 'blocked'],
    queryFn: () => friendApi.getBlockedUsers(0, 20),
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

  const unblockMutation = useMutation({
    mutationFn: (blockedId: string) => friendApi.unblockUser(blockedId),
    onSuccess: () => {
      toast.success('Đã bỏ chặn người dùng');
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['friendship-status'] });
    },
    onError: () => toast.error('Không thể bỏ chặn người dùng'),
  });

  const friends = friendsData?.content || [];
  const pendingRequests = pendingData?.content || [];
  const sentRequests = sentData?.content || [];
  const blockedUsers = blockedData?.content || [];

  return (
    <div className="space-y-4">
      {/* Sub tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark shadow-xs flex-wrap">
        <button
          onClick={() => setSubTab('pending')}
          className={`flex-1 min-w-[120px] py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
            subTab === 'pending'
              ? 'bg-fb-primary text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <span>Lời mời kết bạn</span>
          {pendingRequests.length > 0 && (
            <span
              className={`text-micro px-1.5 py-0.2 rounded-full font-bold ${
                subTab === 'pending' ? 'bg-white text-fb-primary' : 'bg-red-500 text-white'
              }`}
            >
              {pendingRequests.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setSubTab('sent')}
          className={`flex-1 min-w-[110px] py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
            subTab === 'sent'
              ? 'bg-fb-primary text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <span>Đã gửi ({sentRequests.length})</span>
        </button>

        <button
          onClick={() => setSubTab('friends')}
          className={`flex-1 min-w-[110px] py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
            subTab === 'friends'
              ? 'bg-fb-primary text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <span>Tất cả bạn bè ({friends.length})</span>
        </button>

        <button
          onClick={() => setSubTab('suggestions')}
          className={`flex-1 min-w-[90px] py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
            subTab === 'suggestions'
              ? 'bg-fb-primary text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <span>Gợi ý ({suggestions.length})</span>
        </button>

        <button
          onClick={() => setSubTab('blocked')}
          className={`flex-1 min-w-[90px] py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
            subTab === 'blocked'
              ? 'bg-fb-primary text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Đã chặn</span>
          {blockedUsers.length > 0 && (
            <span
              className={`text-micro px-1.5 py-0.2 rounded-full font-bold ${
                subTab === 'blocked' ? 'bg-white text-fb-primary' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {blockedUsers.length}
            </span>
          )}
        </button>
      </div>

      {/* Pending Requests View */}
      {subTab === 'pending' && (
        <div className="space-y-3">
          {pendingRequests.length === 0 ? (
            <div className="p-8 text-center bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark text-slate-500 text-xs">
              <Users className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              Không có lời mời kết bạn nào đang chờ duyệt.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {pendingRequests.map((req: FriendResponse) => (
                <div
                  key={req.friendshipId}
                  className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-3.5 space-y-3 shadow-card"
                >
                  <div className="flex items-center gap-3">
                    <div
                      onClick={() => navigate(`/profile/${req.friend.username || req.friend.id}`)}
                      className="cursor-pointer hover:opacity-90 transition-opacity shrink-0"
                    >
                      <Avatar src={req.friend.avatarUrl} name={req.friend.fullName} size="lg" isVerified={req.friend.isVerified} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        onClick={() => navigate(`/profile/${req.friend.username || req.friend.id}`)}
                        className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate cursor-pointer hover:underline hover:text-fb-primary transition-colors flex items-center gap-1"
                      >
                        <span className="truncate">{req.friend.fullName}</span>
                        <VerifiedBadge isVerified={req.friend.isVerified} size="sm" />
                      </div>
                      {req.friend.username && !isUuid(req.friend.username) && (
                        <p className="text-xs text-slate-500 truncate">@{req.friend.username}</p>
                      )}
                      <div className="text-caption mt-0.5">
                        <MutualFriendsHover
                          targetUserId={req.friend.id}
                          targetUsername={!isUuid(req.friend.username) ? req.friend.username : undefined}
                          initialCount={req.mutualFriendsCount}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => acceptMutation.mutate(req.friend.id)}
                      className="flex-1 py-1.5 rounded-lg bg-fb-primary hover:bg-fb-primary-hover text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                    >
                      <Check className="w-4 h-4" />
                      Xác nhận
                    </button>
                    <button
                      onClick={() => rejectMutation.mutate(req.friend.id)}
                      className="flex-1 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                    >
                      <X className="w-4 h-4" />
                      Xóa
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sent Friend Requests View */}
      {subTab === 'sent' && (
        <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-4 shadow-card">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
            <Users className="w-4 h-4 text-fb-primary" />
            Lời mời kết bạn đã gửi ({sentRequests.length})
          </h3>

          {sentRequests.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <Users className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-medium">Bạn chưa gửi lời mời kết bạn nào</p>
            </div>
          ) : (
            <div className="divide-y divide-divider-light/40 dark:divide-divider-dark/40">
              {sentRequests.map((req) => (
                <div
                  key={req.friend.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div
                    onClick={() => navigate(`/profile/${req.friend.username || req.friend.id}`)}
                    className="flex items-center gap-3 cursor-pointer group min-w-0 flex-1"
                  >
                    <Avatar src={req.friend.avatarUrl} name={req.friend.fullName} size="md" isVerified={req.friend.isVerified} />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-fb-primary transition-colors flex items-center gap-1">
                        <span className="truncate">{req.friend.fullName}</span>
                        <VerifiedBadge isVerified={req.friend.isVerified} size="sm" />
                      </div>
                      {req.friend.username && (
                        <p className="text-xs text-slate-400 truncate">@{req.friend.username}</p>
                      )}
                      <div className="text-caption text-slate-500 mt-0.5">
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
                    className="px-3.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Thu hồi</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Friends List View */}
      {subTab === 'friends' && (
        <div className="space-y-3">
          {friends.length === 0 ? (
            <div className="p-8 text-center bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark text-slate-500 text-xs">
              Bạn chưa có người bạn nào trong danh sách. Hãy xem gợi ý để kết nối!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {friends.map((item: FriendResponse) => (
                <div
                  key={item.friendshipId}
                  className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-3.5 flex items-center justify-between gap-3 shadow-card"
                >
                  <div
                    onClick={() => navigate(`/profile/${item.friend.username || item.friend.id}`)}
                    className="flex items-center gap-3 min-w-0 cursor-pointer group"
                  >
                    <Avatar src={item.friend.avatarUrl} name={item.friend.fullName} size="md" isOnline isVerified={item.friend.isVerified} />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate group-hover:underline group-hover:text-fb-primary transition-colors flex items-center gap-1">
                        <span className="truncate">{item.friend.fullName}</span>
                        <VerifiedBadge isVerified={item.friend.isVerified} size="sm" />
                      </div>
                      {item.friend.username && !isUuid(item.friend.username) && (
                        <p className="text-xs text-slate-500 truncate">@{item.friend.username}</p>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => unfriendMutation.mutate(item.friend.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-xs font-medium transition-colors"
                    title="Hủy kết bạn"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Suggestions View */}
      {subTab === 'suggestions' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {suggestions.map((sug: FriendResponse) => (
            <div
              key={sug.friend.id}
              className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-3.5 flex items-center justify-between gap-3 shadow-card"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  onClick={() => navigate(`/profile/${sug.friend.username || sug.friend.id}`)}
                  className="cursor-pointer hover:opacity-90 transition-opacity shrink-0"
                >
                  <Avatar src={sug.friend.avatarUrl} name={sug.friend.fullName} size="md" isVerified={sug.friend.isVerified} />
                </div>
                <div className="min-w-0">
                  <div
                    onClick={() => navigate(`/profile/${sug.friend.username || sug.friend.id}`)}
                    className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate cursor-pointer hover:underline hover:text-fb-primary transition-colors flex items-center gap-1"
                  >
                    <span className="truncate">{sug.friend.fullName}</span>
                    <VerifiedBadge isVerified={sug.friend.isVerified} size="sm" />
                  </div>
                  <div className="text-xs text-slate-500">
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
                className="px-3 py-1.5 rounded-lg bg-fb-primary hover:bg-fb-primary-hover text-white text-xs font-semibold flex items-center gap-1 transition-colors shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Thêm bạn
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Blocked Users View */}
      {subTab === 'blocked' && (
        <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-4 shadow-card">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
            Danh sách người dùng đã chặn ({blockedUsers.length})
          </h3>

          {blockedUsers.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <ShieldAlert className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-medium">Bạn chưa chặn người dùng nào</p>
            </div>
          ) : (
            <div className="divide-y divide-divider-light/40 dark:divide-divider-dark/40">
              {blockedUsers.map((item) => (
                <div
                  key={item.friend.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div
                    onClick={() => navigate(`/profile/${item.friend.username || item.friend.id}`)}
                    className="flex items-center gap-3 cursor-pointer group min-w-0 flex-1"
                  >
                    <Avatar src={item.friend.avatarUrl} name={item.friend.displayName || item.friend.fullName} size="md" isVerified={item.friend.isVerified} />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-fb-primary transition-colors flex items-center gap-1">
                        <span className="truncate">{item.friend.displayName || item.friend.fullName}</span>
                        <VerifiedBadge isVerified={item.friend.isVerified} size="sm" />
                      </div>
                      {item.friend.username && (
                        <p className="text-xs text-slate-400 truncate">@{item.friend.username}</p>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => unblockMutation.mutate(item.friend.id)}
                    disabled={unblockMutation.isPending}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <Unlock className="w-3.5 h-3.5 text-amber-500" />
                    <span>Bỏ chặn</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
