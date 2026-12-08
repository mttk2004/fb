import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { MessageSquare, MessageCircle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { chatApi } from '@/features/chat/api/chatApi';
import { profileApi } from '@/features/profile/api/profileApi';
import { useChatStore } from '@/features/chat/stores/useChatStore';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { formatRelativeTime, formatFullDateTime } from '@/lib/utils';
import { ConversationSummary, UserProfile } from '@/types';

interface ChatConversationsPopoverProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChatConversationsPopover: React.FC<ChatConversationsPopoverProps> = ({
  isOpen,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const { openChat, activeTarget, closeChat } = useChatStore();
  const [conversationToDelete, setConversationToDelete] = useState<{ userId: string; name: string } | null>(null);

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ['chat', 'conversations'],
    queryFn: () => chatApi.getConversations(),
    enabled: isOpen,
    staleTime: 10_000,
    refetchInterval: isOpen ? 20_000 : false,
    refetchIntervalInBackground: false,
  });

  // Lấy danh sách ID người chat để tải thông tin hồ sơ (fullName, avatar)
  const otherUserIds = useMemo(() => {
    return Array.from(new Set(conversations.map((c) => c.otherUserId)));
  }, [conversations]);

  const { data: userProfiles = [] } = useQuery({
    queryKey: ['chat', 'batch-profiles', otherUserIds.slice().sort().join(',')],
    queryFn: () => profileApi.getBatchProfiles(otherUserIds),
    enabled: otherUserIds.length > 0 && isOpen,
    staleTime: 60000,
  });

  const profileMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    userProfiles.forEach((p) => map.set(p.userId, p));
    return map;
  }, [userProfiles]);

  const deleteConversationMutation = useMutation({
    mutationFn: (otherUserId: string) => chatApi.deleteConversation(otherUserId),
    onSuccess: (_, otherUserId) => {
      toast.success('Đã xóa cuộc trò chuyện');
      setConversationToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'messages', otherUserId] });
      if (activeTarget?.userId === otherUserId) {
        closeChat();
      }
    },
    onError: () => {
      toast.error('Không thể xóa cuộc trò chuyện');
      setConversationToDelete(null);
    },
  });

  const handleDeleteConversation = (e: React.MouseEvent, otherUserId: string, name: string) => {
    e.stopPropagation();
    setConversationToDelete({ userId: otherUserId, name });
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <m.div
            key="chat-popover-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 z-40"
            onClick={onClose}
          />
        )}
        {isOpen && (
          <m.div
            key="chat-popover-panel"
            initial={{ opacity: 0, scale: 0.95, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-full sm:absolute sm:right-0 sm:mt-2 sm:w-96 rounded-2xl bg-surface-light dark:bg-surface-dark shadow-popover border border-divider-light dark:border-divider-dark z-50 overflow-hidden origin-top-right"
          >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-divider-light dark:border-divider-dark">
          <h3 className="font-display text-base font-bold text-orbi-ink dark:text-[#F5F1EB] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-orbi-primary" />
            Đoạn chat
          </h3>
        </div>

        {/* List */}
        <div className="max-h-[420px] overflow-y-auto divide-y divide-divider-light/60 dark:divide-divider-dark">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex gap-3 animate-pulse">
                  <div className="w-10 h-10 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 bg-orbi-oat dark:bg-orbi-oat-dark rounded-full w-3/4" />
                    <div className="h-2 bg-orbi-oat dark:bg-orbi-oat-dark rounded-full w-1/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <div className="py-12 text-center text-orbi-muted dark:text-[#9A9086]">
              <MessageCircle className="w-10 h-10 mx-auto text-orbi-muted/35 mb-2" />
              <p className="text-sm font-medium text-orbi-ink dark:text-[#F5F1EB]">Chưa có cuộc trò chuyện nào</p>
              <p className="text-xs text-orbi-muted mt-1">Truy cập trang cá nhân của bạn bè để bắt đầu nhắn tin</p>
            </div>
          ) : (
            conversations.map((conv: ConversationSummary) => {
              const profile = profileMap.get(conv.otherUserId);
              const displayName = profile?.fullName || profile?.username || `User ${conv.otherUserId.substring(0, 8)}`;
              const avatarUrl = profile?.avatarUrl;

              return (
                <div
                  key={conv.conversationId}
                  onClick={() => {
                    openChat({
                      userId: conv.otherUserId,
                      fullName: displayName,
                      avatarUrl: avatarUrl || undefined,
                    });
                    onClose();
                  }}
                  className={`group flex items-start gap-3 p-3.5 hover:bg-orbi-oat/60 dark:hover:bg-orbi-oat-dark/60 transition-colors cursor-pointer relative ${
                    conv.unreadCount > 0 ? 'bg-orbi-primary/[0.06] font-semibold' : ''
                  }`}
                >
                  <Avatar src={avatarUrl || undefined} name={displayName} size="md" isVerified={profile?.isVerified} />
                  <div className="flex-1 min-w-0 pr-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1 min-w-0 pr-2">
                        <h5 className="text-xs font-semibold text-orbi-ink dark:text-[#F5F1EB] truncate">
                          {displayName}
                        </h5>
                        <VerifiedBadge isVerified={profile?.isVerified} size="sm" />
                        {profile?.isActive === false && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#FFDAD6] text-[#93000A] dark:bg-rose-950/60 dark:text-rose-300 font-medium shrink-0">
                            Bị khóa
                          </span>
                        )}
                      </div>
                      <span
                        title={formatFullDateTime(conv.lastMessageAt)}
                        className="text-micro text-orbi-muted dark:text-[#9A9086] shrink-0"
                      >
                        {formatRelativeTime(conv.lastMessageAt)}
                      </span>
                    </div>
                    <p className="text-xs text-orbi-muted dark:text-[#B5ABA1] truncate mt-0.5">
                      {conv.lastMessage}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 self-center">
                    {conv.unreadCount > 0 && (
                      <span className="w-2 h-2 rounded-full bg-orbi-primary" />
                    )}
                    <button
                      onClick={(e) => handleDeleteConversation(e, conv.otherUserId, displayName)}
                      className="p-1.5 rounded-full hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-muted hover:text-[#93000A] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Xóa cuộc trò chuyện"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Modal xác nhận xóa cuộc trò chuyện */}
      <ConfirmModal
        isOpen={Boolean(conversationToDelete)}
        onClose={() => setConversationToDelete(null)}
        onConfirm={() => {
          if (conversationToDelete) {
            deleteConversationMutation.mutate(conversationToDelete.userId);
          }
        }}
        title="Xóa cuộc trò chuyện?"
        message={`Bạn có chắc chắn muốn xóa toàn bộ tin nhắn trong cuộc trò chuyện với ${conversationToDelete?.name || 'người dùng này'} không? Thao tác này không thể hoàn tác.`}
        confirmText="Xóa"
        cancelText="Hủy"
        isLoading={deleteConversationMutation.isPending}
      />
    </>
  );
};
