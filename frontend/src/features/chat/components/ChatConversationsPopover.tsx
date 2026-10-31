import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageSquare, MessageCircle } from 'lucide-react';
import { chatApi } from '@/features/chat/api/chatApi';
import { useChatStore } from '@/features/chat/stores/useChatStore';
import { Avatar } from '@/components/ui/Avatar';
import { formatRelativeTime } from '@/lib/utils';
import { ConversationSummary } from '@/types';

interface ChatConversationsPopoverProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChatConversationsPopover: React.FC<ChatConversationsPopoverProps> = ({
  isOpen,
  onClose,
}) => {
  const { openChat } = useChatStore();

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ['chat', 'conversations'],
    queryFn: () => chatApi.getConversations(),
    enabled: isOpen,
    refetchInterval: 10000,
  });

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div className="absolute right-0 top-full mt-2 w-80 sm:w-88 rounded-xl bg-surface-light dark:bg-surface-dark shadow-popover border border-divider-light/60 dark:border-divider-dark z-50 overflow-hidden animate-scale-in">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-divider-light/60 dark:border-divider-dark">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-fb-primary" />
            Đoạn chat
          </h3>
        </div>

        {/* List */}
        <div className="max-h-[380px] overflow-y-auto divide-y divide-divider-light/30 dark:divide-divider-dark/40">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex gap-3 animate-pulse">
                  <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-3/4" />
                    <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-1/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <MessageCircle className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-medium">Chưa có cuộc trò chuyện nào</p>
              <p className="text-xs text-slate-400 mt-1">Truy cập trang cá nhân của bạn bè để bắt đầu nhắn tin</p>
            </div>
          ) : (
            conversations.map((conv: ConversationSummary) => (
              <div
                key={conv.conversationId}
                onClick={() => {
                  openChat({
                    userId: conv.otherUserId,
                    fullName: `Người dùng ${conv.otherUserId.substring(0, 6)}`,
                  });
                  onClose();
                }}
                className={`flex items-start gap-3 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer ${
                  conv.unreadCount > 0 ? 'bg-blue-50/50 dark:bg-blue-950/20 font-semibold' : ''
                }`}
              >
                <Avatar name={conv.otherUserId} size="md" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      User {conv.otherUserId.substring(0, 8)}
                    </h5>
                    <span className="text-[10px] text-slate-400">
                      {formatRelativeTime(conv.lastMessageAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                    {conv.lastMessage}
                  </p>
                </div>
                {conv.unreadCount > 0 && (
                  <span className="w-2 h-2 rounded-full bg-fb-primary shrink-0 self-center" />
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
};
