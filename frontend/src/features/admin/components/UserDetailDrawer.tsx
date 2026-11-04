import React, { useState, useEffect } from 'react';
import {
  X,
  User as UserIcon,
  Lock,
  Unlock,
  AlertTriangle,
  Copy,
  Check,
  Send,
  Calendar,
  Shield,
  Sparkles,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { AdminUserItem } from '@/types';
import { toast } from 'sonner';

interface UserDetailDrawerProps {
  user: AdminUserItem | null;
  currentUserId?: string;
  isLockPending: boolean;
  isWarnPending: boolean;
  onClose: () => void;
  onToggleStatus: (userId: string, currentActive: boolean) => void;
  onSendWarning: (userId: string, reason: string) => void;
}

const PRESET_WARNINGS = [
  'Spam hoặc quảng cáo không phép',
  'Ngôn từ thù địch, xúc phạm thành viên khác',
  'Đăng tải hình ảnh / video không phù hợp',
  'Giả mạo danh tính người khác',
];

export const UserDetailDrawer: React.FC<UserDetailDrawerProps> = ({
  user,
  currentUserId,
  isLockPending,
  isWarnPending,
  onClose,
  onToggleStatus,
  onSendWarning,
}) => {
  const [copiedId, setCopiedId] = useState(false);
  const [showWarningForm, setShowWarningForm] = useState(false);
  const [warningReason, setWarningReason] = useState('');
  const [confirmingLock, setConfirmingLock] = useState(false);

  useEffect(() => {
    setShowWarningForm(false);
    setWarningReason('');
    setConfirmingLock(false);
  }, [user?.userId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!user) return null;

  const isMe = currentUserId === user.userId;
  const isActive = user.isActive ?? true;

  const handleCopyId = () => {
    navigator.clipboard.writeText(user.userId);
    setCopiedId(true);
    toast.success('Đã sao chép User ID vào bộ nhớ tạm');
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleSubmitWarning = (e: React.FormEvent) => {
    e.preventDefault();
    if (!warningReason.trim()) return;
    onSendWarning(user.userId, warningReason.trim());
    setShowWarningForm(false);
    setWarningReason('');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden animate-fade-in">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity cursor-pointer"
      />

      {/* Slide-over Sheet */}
      <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-slide-in-right">
          {/* Drawer Header */}
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <UserIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Hồ sơ Người dùng
                </h3>
                <p className="text-[11px] text-slate-400">Xem và quản lý quyền tài khoản</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Body (Scrollable) */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* User Hero Banner & Avatar */}
            <div className="relative rounded-2xl bg-gradient-to-br from-indigo-500/10 via-slate-100 to-indigo-500/5 dark:from-indigo-950/40 dark:via-slate-800/60 dark:to-slate-900 p-5 border border-slate-200/70 dark:border-slate-800 flex items-start gap-4">
              <Avatar
                src={user.avatarUrl || undefined}
                name={user.fullName}
                size="lg"
                className="w-16 h-16 rounded-2xl ring-4 ring-white dark:ring-slate-800 shadow-md shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h4 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {user.fullName}
                  </h4>
                  {user.isVerified && <VerifiedBadge size="sm" />}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">@{user.username}</div>
                <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                  <span
                    className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${
                      user.role === 'ROLE_ADMIN'
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {user.role === 'ROLE_ADMIN' ? 'Quản trị viên' : 'Người dùng'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border-rose-200 dark:border-rose-800'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`}
                    />
                    {isActive ? 'Đang hoạt động' : 'Tài khoản bị khóa'}
                  </span>
                </div>
              </div>
            </div>

            {/* Information Key-Value Details */}
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 text-xs bg-slate-50/40 dark:bg-slate-900/30">
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">User ID</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-slate-900 dark:text-slate-200 font-medium">
                    {user.userId}
                  </span>
                  <button
                    onClick={handleCopyId}
                    title="Sao chép ID"
                    className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    {copiedId ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Tích xanh VIP</span>
                <span className="font-medium text-slate-900 dark:text-slate-200 flex items-center gap-1">
                  {user.isVerified ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                      Đã kích hoạt
                    </>
                  ) : (
                    'Chưa đăng ký'
                  )}
                </span>
              </div>

              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Giới tính</span>
                <span className="font-medium text-slate-900 dark:text-slate-200">
                  {user.gender === 'MALE'
                    ? 'Nam'
                    : user.gender === 'FEMALE'
                    ? 'Nữ'
                    : user.gender || 'Chưa cập nhật'}
                </span>
              </div>

              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Ngày sinh</span>
                <span className="font-medium text-slate-900 dark:text-slate-200 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  {user.dob || 'Chưa cập nhật'}
                </span>
              </div>

              <div className="px-4 py-3">
                <span className="text-slate-500 dark:text-slate-400 block mb-1">Tiểu sử (Bio)</span>
                <p className="text-slate-800 dark:text-slate-200 italic leading-relaxed">
                  {user.bio || 'Chưa có tiểu sử giới thiệu.'}
                </p>
              </div>
            </div>

            {/* INLINE WARNING SECTION (Zero Nested Modals!) */}
            {showWarningForm && !isMe && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-3 animate-scale-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-400">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                    Gửi Cảnh báo tới @{user.username}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowWarningForm(false)}
                    className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>

                <form onSubmit={handleSubmitWarning} className="space-y-3">
                  <textarea
                    rows={3}
                    required
                    value={warningReason}
                    onChange={(e) => setWarningReason(e.target.value)}
                    placeholder="Nhập nội dung cảnh báo vi phạm tiêu chuẩn..."
                    className="w-full text-xs p-2.5 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none"
                  />

                  {/* Quick Preset Chips */}
                  <div className="flex flex-wrap gap-1">
                    {PRESET_WARNINGS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setWarningReason(p)}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-amber-200/80 dark:border-amber-800/60 text-slate-700 dark:text-slate-300 hover:bg-amber-100/50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowWarningForm(false)}
                      className="text-xs h-7 px-2.5"
                    >
                      Hủy
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={isWarnPending || !warningReason.trim()}
                      className="text-xs h-7 px-3 bg-amber-600 hover:bg-amber-700 border-none text-white gap-1"
                    >
                      <Send className="w-3 h-3" />
                      {isWarnPending ? 'Đang gửi...' : 'Gửi cảnh báo'}
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* Drawer Actions Footer */}
          <div className="p-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between gap-3">
            {!isMe && !showWarningForm ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowWarningForm(true)}
                className="text-xs text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/80 hover:bg-amber-50 dark:hover:bg-amber-950/30 gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Cảnh báo
              </Button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
                Đóng
              </Button>

              {!isMe && (
                confirmingLock ? (
                  <div className="flex items-center gap-1.5 animate-scale-in">
                    <Button
                      variant={isActive ? 'danger' : 'primary'}
                      size="sm"
                      disabled={isLockPending}
                      onClick={() => {
                        onToggleStatus(user.userId, isActive);
                        setConfirmingLock(false);
                      }}
                      className="text-xs"
                    >
                      {isActive ? 'Xác nhận khóa?' : 'Xác nhận mở?'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmingLock(false)}
                      className="text-xs px-2"
                    >
                      Hủy
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant={isActive ? 'danger' : 'primary'}
                    size="sm"
                    onClick={() => setConfirmingLock(true)}
                    className="text-xs gap-1.5"
                  >
                    {isActive ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Khóa tài khoản
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        Mở khóa
                      </>
                    )}
                  </Button>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
