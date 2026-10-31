import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Send, Minus, MessageCircle } from 'lucide-react';
import { chatApi } from '@/features/chat/api/chatApi';
import { useChatStore } from '@/features/chat/stores/useChatStore';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { Avatar } from '@/components/ui/Avatar';
import { formatRelativeTime } from '@/lib/utils';
import { ChatMessage } from '@/types';

export const ChatFloatingBox: React.FC = () => {
  const queryClient = useQueryClient();
  const { activeTarget, isOpen, closeChat } = useChatStore();
  const currentUser = useAuthStore((s) => s.currentUser);
  const [content, setContent] = useState('');
  const [isMinimized, setIsMinimized] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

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
    onSuccess: (newMsg) => {
      setContent('');
      queryClient.setQueryData(
        ['chat', 'messages', activeTarget?.userId],
        (old: ChatMessage[] = []) => [newMsg, ...old]
      );
      queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'unread-count'] });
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

  if (!isOpen || !activeTarget) return null;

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

  return (
    <div className="fixed bottom-0 right-4 sm:right-10 w-80 sm:w-88 bg-surface-light dark:bg-surface-dark rounded-t-2xl shadow-2xl border border-divider-light/80 dark:border-divider-dark z-50 overflow-hidden flex flex-col transition-all duration-200">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 bg-white dark:bg-slate-900 border-b border-divider-light/60 dark:border-divider-dark shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar src={activeTarget.avatarUrl || undefined} name={activeTarget.fullName} size="sm" />
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeTarget.fullName}
            </h4>
            <span className="text-[10px] text-emerald-500 font-medium">Trực tuyến</span>
          </div>
        </div>
        <div className="flex items-center gap-1">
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
          <div className="h-80 overflow-y-auto p-3.5 space-y-2.5 bg-slate-50/60 dark:bg-slate-950/40 text-xs">
            {isLoading ? (
              <div className="h-full flex items-center justify-center text-slate-400">
                <span>Đang tải tin nhắn...</span>
              </div>
            ) : sortedMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-1">
                <MessageCircle className="w-8 h-8 text-slate-300 dark:text-slate-700" />
                <p>Chưa có tin nhắn nào</p>
                <p className="text-[10px]">Hãy gửi lời chào đến {activeTarget.fullName}!</p>
              </div>
            ) : (
              sortedMessages.map((msg) => {
                const isMe = msg.senderId === currentUser?.userId;
                return (
                  <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[78%] px-3 py-2 rounded-2xl break-words leading-relaxed ${
                        isMe
                          ? 'bg-fb-primary text-white rounded-br-xs shadow-xs'
                          : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-divider-light/60 dark:border-divider-dark rounded-bl-xs shadow-xs'
                      }`}
                    >
                      {msg.content}
                    </div>
                    <span className="text-[9px] text-slate-400 mt-0.5 px-1">
                      {formatRelativeTime(msg.createdAt)}
                    </span>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input bar */}
          <form
            onSubmit={handleSend}
            className="p-2.5 bg-white dark:bg-slate-900 border-t border-divider-light/60 dark:border-divider-dark flex items-center gap-2"
          >
            <input
              type="text"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Nhập tin nhắn..."
              maxLength={5000}
              className="flex-1 text-xs px-3 py-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border-none focus:outline-none focus:ring-1 focus:ring-fb-primary"
            />
            <button
              type="submit"
              disabled={!content.trim() || sendMutation.isPending}
              className="p-2 rounded-full bg-fb-primary text-white hover:bg-fb-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all shrink-0 shadow-xs"
              title="Gửi"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </>
      )}
    </div>
  );
};
