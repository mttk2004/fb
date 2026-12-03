import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Send, Minus, MessageCircle, Trash2, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { chatApi } from '@/features/chat/api/chatApi';
import { profileApi } from '@/features/profile/api/profileApi';
import { friendApi } from '@/features/friendship/api/friendApi';
import { useChatStore } from '@/features/chat/stores/useChatStore';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { formatRelativeTime } from '@/lib/utils';
import { ChatMessage, FriendshipStatus } from '@/types';

export const ChatFloatingBox: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeTarget, isOpen, closeChat } = useChatStore();
  const currentUser = useAuthStore((s) => s.currentUser);
  const [content, setContent] = useState('');
  const [isMinimized, setIsMinimized] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Tải thông tin hồ sơ người dùng để lấy họ tên và avatar chính xác
  const { data: targetProfile } = useQuery({
    queryKey: ['profile', activeTarget?.userId],
    queryFn: () => (activeTarget?.userId ? profileApi.getUserProfile(activeTarget.userId) : null),
    enabled: Boolean(activeTarget?.userId && isOpen),
    staleTime: 60000,
  });

  const displayName = targetProfile?.fullName || targetProfile?.username || activeTarget?.fullName || 'Người dùng';
  const avatarUrl = targetProfile?.avatarUrl || activeTarget?.avatarUrl;

  // Kiểm tra mối quan hệ bạn bè để hiển thị badge "Người lạ" (dùng chung queryKey 'friendship-status' để cập nhật realtime khi hủy kết bạn)
  const { data: friendshipStatus } = useQuery({
    queryKey: ['friendship-status', activeTarget?.userId],
    queryFn: () => (activeTarget?.userId ? friendApi.getStatus(activeTarget.userId) : Promise.resolve(FriendshipStatus.NONE)),
    enabled: Boolean(activeTarget?.userId && isOpen),
  });

  const isFriend = friendshipStatus === FriendshipStatus.ACCEPTED || friendshipStatus === FriendshipStatus.FRIENDS;

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ['chat', 'messages', activeTarget?.userId],
    queryFn: () => (activeTarget ? chatApi.getMessages(activeTarget.userId, 0, 50) : Promise.resolve([])),
    enabled: Boolean(activeTarget && isOpen),
    refetchInterval: 5000,
  });

  const sendMutation = useMutation({
    mutationFn: (text: string) => {
      if (!activeTarget) throw new Error('No recipient');
      return chatApi.sendMessage({ recipientId: activeTarget.userId, content: text });
    },
    onMutate: () => {
      const textToSend = content;
      setContent('');
      return { previousContent: textToSend };
    },
    onSuccess: (newMsg) => {
      queryClient.setQueryData(
        ['chat', 'messages', activeTarget?.userId],
        (old: ChatMessage[] = []) => [newMsg, ...old]
      );
      queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'unread-count'] });
    },
    onError: (err: any, _, context: any) => {
      setContent(context?.previousContent || '');
      toast.error(err.response?.data?.message || 'Không thể gửi tin nhắn. Vui lòng thử lại!');
    },
  });

  const deleteConversationMutation = useMutation({
    mutationFn: (otherUserId: string) => chatApi.deleteConversation(otherUserId),
    onSuccess: () => {
      toast.success('Đã xóa toàn bộ cuộc trò chuyện');
      setIsDeleteModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'unread-count'] });
      if (activeTarget?.userId) {
        queryClient.setQueryData(['chat', 'messages', activeTarget.userId], []);
      }
      closeChat();
    },
    onError: () => {
      toast.error('Không thể xóa cuộc trò chuyện');
      setIsDeleteModalOpen(false);
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (targetId: string) => chatApi.markAsRead(targetId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'unread-count'] });
    },
  });

  useEffect(() => {
    if (activeTarget?.userId && isOpen) {
      markReadMutation.mutate(activeTarget.userId);
    }
  }, [activeTarget?.userId, isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!isOpen || !activeTarget || !currentUser) return null;

  // Sắp xếp tin nhắn theo thứ tự từ cũ đến mới để hiển thị luồng chat
  const sortedMessages = [...messages].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = content.trim();
    if (!trimmed || sendMutation.isPending) return;
    sendMutation.mutate(trimmed);
  };

  const handleDeleteConversation = () => {
    setIsDeleteModalOpen(true);
  };

  const handleNavigateToProfile = () => {
    const target = targetProfile?.username || activeTarget?.userId;
    if (target) {
      navigate(`/profile/${target}`);
    }
  };

  return (
    <>
      <div className="fixed inset-x-2 bottom-16 sm:inset-x-auto sm:bottom-0 sm:right-10 sm:w-96 bg-surface-light dark:bg-surface-dark rounded-2xl sm:rounded-b-none sm:rounded-t-2xl shadow-2xl border border-divider-light/80 dark:border-divider-dark z-50 overflow-hidden flex flex-col transition-all duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-white dark:bg-slate-900 border-b border-divider-light/60 dark:border-divider-dark shadow-xs">
          <div
            onClick={handleNavigateToProfile}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
            title={`Xem trang cá nhân của ${displayName}`}
          >
            <Avatar src={avatarUrl || undefined} name={displayName} size="sm" isVerified={targetProfile?.isVerified} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex items-center gap-1 min-w-0">
                  <h4 className="text-subhead font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:underline group-hover:text-fb-primary transition-colors">
                    {displayName}
                  </h4>
                  <VerifiedBadge isVerified={targetProfile?.isVerified} size="sm" />
                </div>
                {!isFriend && (
                  <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800/60 shrink-0">
                    Người lạ
                  </span>
                )}
              </div>
              {targetProfile?.isActive === false ? (
                <span className="text-xs text-rose-500 font-medium flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  Tài khoản bị khóa
                </span>
              ) : (
                <span className="text-xs text-emerald-500 font-medium">Trực tuyến</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={handleDeleteConversation}
              disabled={deleteConversationMutation.isPending}
              className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-rose-500 transition-colors"
              title="Xóa cuộc trò chuyện"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setIsMinimized(!isMinimized)}
              className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors"
              title="Thu nhỏ"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              onClick={closeChat}
              className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-rose-500 transition-colors"
              title="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!isMinimized && (
          <>
            {/* Messages list */}
            <div className="h-[360px] overflow-y-auto p-3.5 space-y-2.5 bg-slate-50/60 dark:bg-slate-950/40 text-sm">
              {isLoading ? (
                <div className="h-full flex items-center justify-center text-slate-400">
                  <span className="text-sm">Đang tải tin nhắn...</span>
                </div>
              ) : sortedMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-1">
                  <MessageCircle className="w-8 h-8 text-slate-300 dark:text-slate-700" />
                  <p className="text-sm font-medium">Chưa có tin nhắn nào</p>
                  <p className="text-xs text-slate-400">Hãy gửi lời chào đến {displayName}!</p>
                </div>
              ) : (
                sortedMessages.map((msg) => {
                  const isMe = msg.senderId === currentUser?.userId;
                  return (
                    <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl break-words text-sm leading-relaxed ${
                          isMe
                            ? 'bg-fb-primary text-white rounded-br-xs shadow-xs'
                            : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-divider-light/60 dark:border-divider-dark rounded-bl-xs shadow-xs'
                        }`}
                      >
                        {msg.content}
                      </div>
                      <span className="text-caption text-slate-400 mt-1 px-1">
                        {formatRelativeTime(msg.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input bar hoặc Banner khóa tài khoản */}
            {targetProfile?.isActive === false ? (
              <div className="p-3.5 bg-slate-100 dark:bg-slate-800/90 border-t border-divider-light/60 dark:border-divider-dark text-center text-xs text-slate-500 dark:text-slate-400 font-medium flex items-center justify-center gap-1.5 select-none">
                <Lock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>Tài khoản này đã bị khóa. Không thể gửi tin nhắn mới.</span>
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="p-2.5 bg-white dark:bg-slate-900 border-t border-divider-light/60 dark:border-divider-dark flex items-center gap-2"
              >
                <input
                  type="text"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={sendMutation.isPending ? 'Đang gửi tin nhắn...' : 'Nhập tin nhắn...'}
                  maxLength={5000}
                  disabled={sendMutation.isPending}
                  className="flex-1 text-sm px-3.5 py-2.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border-none focus:outline-none focus:ring-1 focus:ring-fb-primary disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!content.trim() || sendMutation.isPending}
                  className="p-2.5 rounded-full bg-fb-primary text-white hover:bg-fb-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all shrink-0 shadow-xs"
                  title="Gửi"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </>
        )}
      </div>

      {/* Modal xác nhận xóa cuộc trò chuyện */}
      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={() => {
          if (activeTarget?.userId) {
            deleteConversationMutation.mutate(activeTarget.userId);
          }
        }}
        title="Xóa cuộc trò chuyện?"
        message={`Bạn có chắc chắn muốn xóa toàn bộ tin nhắn trong cuộc trò chuyện với ${displayName} không? Thao tác này không thể hoàn tác.`}
        confirmText="Xóa cuộc trò chuyện"
        cancelText="Hủy"
        isLoading={deleteConversationMutation.isPending}
      />
    </>
  );
};
