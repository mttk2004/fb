import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Heart, MessageCircle, UserPlus, Bell, Trash2, AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { toast } from 'sonner';
import { notificationApi } from '@/features/notification/api/notificationApi';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { formatRelativeTime, formatFullDateTime } from '@/lib/utils';
import { NotificationType, NotificationResponse } from '@/types';

interface NotificationPopoverProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationPopover: React.FC<NotificationPopoverProps> = ({
  isOpen,
  onClose,
}) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'all' | 'single';
    id?: string;
  } | null>(null);
  const [selectedWarning, setSelectedWarning] = useState<NotificationResponse | null>(null);

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationApi.getNotifications(0, 15),
    enabled: isOpen,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationApi.markAsRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationApi.markAllAsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
  });

  const deleteNotificationMutation = useMutation({
    mutationFn: (id: string) => notificationApi.deleteNotification(id),
    onSuccess: () => {
      toast.success('Đã xóa thông báo');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
    onError: () => {
      toast.error('Không thể xóa thông báo');
      setDeleteTarget(null);
    },
  });

  const clearAllMutation = useMutation({
    mutationFn: () => notificationApi.clearAllNotifications(),
    onSuccess: () => {
      toast.success('Đã xóa tất cả thông báo');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
    onError: () => {
      toast.error('Không thể xóa thông báo');
      setDeleteTarget(null);
    },
  });

  if (!isOpen && !selectedWarning) return null;

  const getActionIcon = (type: NotificationType) => {
    switch (type) {
      case NotificationType.POST_LIKE:
        return (
          <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-blue-500 text-white flex items-center justify-center">
            <Heart className="w-3 h-3 fill-white" />
          </div>
        );
      case NotificationType.POST_COMMENT:
      case NotificationType.COMMENT_REPLY:
        return (
          <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center">
            <MessageCircle className="w-3 h-3 fill-white" />
          </div>
        );
      case NotificationType.FRIEND_REQUEST:
      case NotificationType.FRIEND_ACCEPT:
        return (
          <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-fb-primary text-white flex items-center justify-center">
            <UserPlus className="w-3 h-3" />
          </div>
        );
      case NotificationType.SYSTEM_WARNING:
        return (
          <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow">
            <AlertTriangle className="w-3 h-3" />
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={onClose} />
          <div className="absolute right-0 top-full mt-2 w-90 sm:w-96 rounded-xl bg-surface-light dark:bg-surface-dark shadow-popover border border-divider-light/60 dark:border-divider-dark z-50 overflow-hidden animate-scale-in">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-divider-light/60 dark:border-divider-dark">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Thông báo
              </h3>
              <div className="flex items-center gap-3">
                {notifications.length > 0 && (
                  <>
                    <button
                      onClick={() => markAllReadMutation.mutate()}
                      className="text-xs font-semibold text-fb-primary hover:underline flex items-center gap-1 cursor-pointer"
                      title="Đánh dấu tất cả là đã đọc"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Đã đọc
                    </button>
                    <button
                      onClick={() => setDeleteTarget({ type: 'all' })}
                      className="text-xs font-semibold text-rose-500 hover:text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                      title="Xóa tất cả thông báo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Xóa tất cả
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* List */}
            <div className="max-h-[420px] overflow-y-auto divide-y divide-divider-light/30 dark:divide-divider-dark/40">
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
              ) : notifications.length === 0 ? (
                <div className="py-12 text-center text-slate-500">
                  <Bell className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-sm font-medium">Bạn chưa có thông báo mới</p>
                </div>
              ) : (
                notifications.map((notif: NotificationResponse) => {
                  const isWarning =
                    notif.type === NotificationType.SYSTEM_WARNING ||
                    notif.actor?.id === 'admin-system';

                  return (
                    <div
                      key={notif.id}
                      onClick={() => {
                        if (!notif.isRead) markReadMutation.mutate(notif.id);
                        if (isWarning) {
                          setSelectedWarning(notif);
                          onClose();
                          return;
                        }
                        onClose();
                        if (
                          notif.type === NotificationType.FRIEND_REQUEST ||
                          notif.type === NotificationType.FRIEND_ACCEPT
                        ) {
                          navigate('/friends');
                        } else if (notif.targetId) {
                          navigate(`/posts/${notif.targetId}`);
                        } else if (
                          notif.actor?.username &&
                          notif.actor.username !== 'user' &&
                          notif.actor.username !== 'unknown'
                        ) {
                          navigate(`/profile/${notif.actor.username}`);
                        } else if (
                          notif.actor?.id &&
                          notif.actor.id !== 'admin-system' &&
                          notif.actor.id !== 'actor'
                        ) {
                          navigate(`/profile/${notif.actor.id}`);
                        }
                      }}
                      className={`group relative flex items-start gap-3 p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer ${
                        !notif.isRead ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <div className="relative shrink-0">
                        {isWarning ? (
                          <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center ring-2 ring-rose-200 dark:ring-rose-800 shadow-xs">
                            <ShieldAlert className="w-5 h-5" />
                          </div>
                        ) : (
                          <Avatar
                            src={notif.actor?.avatarUrl}
                            name={notif.actor?.fullName || 'User'}
                            size="md"
                            isVerified={notif.actor?.isVerified}
                          />
                        )}
                        {getActionIcon(notif.type)}
                      </div>
                      <div className="flex-1 min-w-0 pr-2">
                        <p className="text-xs text-slate-800 dark:text-slate-200 leading-snug">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1">
                            {notif.actor?.fullName || 'Người dùng'}
                            <VerifiedBadge isVerified={notif.actor?.isVerified} size="sm" />
                          </span>{' '}
                          {notif.content}
                        </p>
                        <p
                          title={formatFullDateTime(notif.createdAt)}
                          className="text-caption text-slate-400 dark:text-slate-500 mt-1 cursor-pointer hover:underline inline-block"
                        >
                          {formatRelativeTime(notif.createdAt)}
                        </p>
                      </div>
                      <div className="shrink-0 flex items-center gap-1 self-center">
                        {!notif.isRead && (
                          <span className="w-2.5 h-2.5 rounded-full bg-fb-primary" />
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget({ type: 'single', id: notif.id });
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-rose-500 transition-all cursor-pointer"
                          title="Xóa thông báo này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      {/* Modal xác nhận xóa thông báo */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget?.type === 'all') {
            clearAllMutation.mutate();
          } else if (deleteTarget?.type === 'single' && deleteTarget.id) {
            deleteNotificationMutation.mutate(deleteTarget.id);
          }
        }}
        title={deleteTarget?.type === 'all' ? 'Xóa tất cả thông báo?' : 'Xóa thông báo?'}
        message={
          deleteTarget?.type === 'all'
            ? 'Bạn có chắc chắn muốn xóa toàn bộ thông báo không? Thao tác này không thể hoàn tác.'
            : 'Bạn có chắc chắn muốn xóa thông báo này không?'
        }
        confirmText="Xóa"
        cancelText="Hủy"
        isLoading={clearAllMutation.isPending || deleteNotificationMutation.isPending}
      />

      {/* Modal Chi tiết Cảnh báo từ Quản trị viên */}
      {selectedWarning && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-scale-in">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-amber-500/10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Cảnh báo từ Quản trị viên
                  </h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Thông báo chính thức từ Hệ thống
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedWarning(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 space-y-2">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Nội dung cảnh báo:
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-white whitespace-pre-wrap">
                  {selectedWarning.content}
                </p>
                <div className="text-[11px] text-slate-400 pt-1">
                  Thời gian: {formatFullDateTime(selectedWarning.createdAt)}
                </div>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-1.5">
                <p>
                  Tài khoản của bạn vừa nhận được thông báo này từ Quản trị viên do có hành vi hoặc nội dung vi phạm <strong>Quy chuẩn cộng đồng</strong> của Facebook Mini.
                </p>
                <p className="text-amber-600 dark:text-amber-400 font-medium">
                  Vui lòng tuân thủ đúng quy định về nội dung, bài viết và bình luận để tránh việc tài khoản bị áp dụng biện pháp hạn chế hoặc tạm khóa.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              {selectedWarning.targetId ? (
                <button
                  type="button"
                  onClick={() => {
                    const tid = selectedWarning.targetId;
                    setSelectedWarning(null);
                    navigate(`/posts/${tid}`);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 cursor-pointer"
                >
                  Xem bài viết liên quan
                </button>
              ) : <div />}

              <button
                type="button"
                onClick={() => setSelectedWarning(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-semibold text-xs transition-colors cursor-pointer"
              >
                Tôi đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal xác nhận xóa thông báo */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget?.type === 'all') {
            clearAllMutation.mutate();
          } else if (deleteTarget?.type === 'single' && deleteTarget.id) {
            deleteNotificationMutation.mutate(deleteTarget.id);
          }
        }}
        title={deleteTarget?.type === 'all' ? 'Xóa tất cả thông báo?' : 'Xóa thông báo?'}
        message={
          deleteTarget?.type === 'all'
            ? 'Bạn có chắc chắn muốn xóa toàn bộ thông báo không? Thao tác này không thể hoàn tác.'
            : 'Bạn có chắc chắn muốn xóa thông báo này không?'
        }
        confirmText="Xóa"
        cancelText="Hủy"
        isLoading={clearAllMutation.isPending || deleteNotificationMutation.isPending}
      />
    </>
  );
};
