import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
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
import { formatRelativeTime, formatFullDateTime } from '@/lib/utils';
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
    staleTime: 5_000,
    refetchInterval: isMinimized ? false : 10_000,
    refetchIntervalInBackground: false,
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

  const shouldRenderBox = Boolean(isOpen && activeTarget && currentUser);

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
      <AnimatePresence>
        {shouldRenderBox && (
          <m.div
            key={activeTarget?.userId || 'chat-box'}
            data-testid="chat-floating-box"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="fixed inset-x-2 bottom-16 sm:inset-x-auto sm:bottom-0 sm:right-8 sm:w-[368px] sm:min-w-[368px] sm:max-w-[368px] bg-surface-light dark:bg-surface-dark rounded-2xl sm:rounded-b-none sm:rounded-t-2xl shadow-modal border border-divider-light dark:border-divider-dark z-50 overflow-hidden flex flex-col origin-bottom-right"
          >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-orbi-oat dark:bg-orbi-oat-dark border-b border-divider-light dark:border-divider-dark">
          <div
            onClick={handleNavigateToProfile}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
            title={`Xem trang cá nhân của ${displayName}`}
          >
            <Avatar src={avatarUrl || undefined} name={displayName} size="sm" isOnline={targetProfile?.isActive !== false} isVerified={targetProfile?.isVerified} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex items-center gap-1 min-w-0">
                  <h4 className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB] truncate group-hover:text-orbi-primary transition-colors">
                    {displayName}
                  </h4>
                  <VerifiedBadge isVerified={targetProfile?.isVerified} size="sm" />
                </div>
                {!isFriend && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-surface-light dark:bg-surface-dark text-orbi-muted dark:text-[#B5ABA1] border border-divider-light dark:border-divider-dark shrink-0">
                    Người lạ
                  </span>
                )}
              </div>
              {targetProfile?.isActive === false ? (
                <span className="text-[11px] text-[#93000A] dark:text-rose-300 font-medium flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  Tài khoản bị khóa
                </span>
              ) : (
                <span className="text-[11px] text-[#3C6753] dark:text-[#6EC299] font-medium">Đang hoạt động</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={handleDeleteConversation}
              disabled={deleteConversationMutation.isPending}
              className="p-1.5 rounded-full hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-muted hover:text-[#93000A] transition-colors cursor-pointer"
              title="Xóa cuộc trò chuyện"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setIsMinimized(!isMinimized)}
              className="p-1.5 rounded-full hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-muted hover:text-orbi-ink dark:hover:text-[#F5F1EB] transition-colors cursor-pointer"
              title="Thu nhỏ"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={closeChat}
              className="p-1.5 rounded-full hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-muted hover:text-[#93000A] transition-colors cursor-pointer"
              title="Đóng"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {!isMinimized && (
          <>
            {/* Messages list */}
            <div className="h-[340px] overflow-y-auto p-4 space-y-2.5 bg-surface-light dark:bg-surface-dark text-sm">
              {isLoading ? (
                <div className="h-full flex items-center justify-center text-orbi-muted">
                  <span className="text-xs">Đang tải tin nhắn...</span>
                </div>
              ) : sortedMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-orbi-muted space-y-1">
                  <MessageCircle className="w-8 h-8 text-orbi-muted/35" />
                  <p className="text-sm font-medium text-orbi-ink dark:text-[#F5F1EB]">Chưa có tin nhắn nào</p>
                  <p className="text-xs text-orbi-muted">Hãy gửi lời chào đến {displayName}!</p>
                </div>
              ) : (
                sortedMessages.map((msg) => {
                  const isMe = msg.senderId === currentUser?.userId;
                  return (
                    <m.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl break-words [overflow-wrap:anywhere] text-[13px] leading-relaxed ${
                          isMe
                            ? 'bg-orbi-primary text-white rounded-br-sm'
                            : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] rounded-bl-sm'
                        }`}
                      >
                        {msg.content}
                      </div>
                      <span
                        title={formatFullDateTime(msg.createdAt)}
                        className="text-[10px] text-orbi-muted/75 dark:text-[#8E847A] mt-1 px-1 cursor-default"
                      >
                        {formatRelativeTime(msg.createdAt)}
                      </span>
                    </m.div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input bar hoặc Banner khóa tài khoản */}
            {targetProfile?.isActive === false ? (
              <div className="p-3.5 bg-orbi-oat dark:bg-orbi-oat-dark border-t border-divider-light dark:border-divider-dark text-center text-xs text-orbi-muted dark:text-[#B5ABA1] font-medium flex items-center justify-center gap-1.5 select-none">
                <Lock className="w-3.5 h-3.5 text-[#93000A] dark:text-rose-300 shrink-0" />
                <span>Tài khoản này đã bị khóa. Không thể gửi tin nhắn mới.</span>
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="p-3 bg-surface-light dark:bg-surface-dark border-t border-divider-light dark:border-divider-dark flex items-center gap-2"
              >
                <input
                  type="text"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={sendMutation.isPending ? 'Đang gửi tin nhắn...' : 'Nhập tin nhắn...'}
                  maxLength={5000}
                  disabled={sendMutation.isPending}
                  className="flex-1 text-xs sm:text-sm px-4 py-2 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/70 border border-divider-light/80 dark:border-divider-dark focus:outline-none focus:ring-2 focus:ring-orbi-primary/30 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!content.trim() || sendMutation.isPending}
                  className="w-9 h-9 rounded-full bg-orbi-primary text-white hover:bg-orbi-primary-hover disabled:opacity-40 disabled:cursor-not-allowed transition-all shrink-0 flex items-center justify-center shadow-xs cursor-pointer"
                  title="Gửi"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </>
        )}
          </m.div>
        )}
      </AnimatePresence>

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
