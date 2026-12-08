import React, { useState, useEffect } from 'react';
import { AlertTriangle, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface WarningDialogProps {
  target: {
    userId: string;
    username: string;
    fullName: string;
  } | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (userId: string, reason: string) => void;
}

const PRESET_WARNINGS = [
  'Spam hoặc quảng cáo không phép',
  'Ngôn từ thù địch, xúc phạm thành viên khác',
  'Đăng tải hình ảnh / video không phù hợp',
  'Giả mạo danh tính người khác',
];

export const WarningDialog: React.FC<WarningDialogProps> = ({
  target,
  isPending,
  onClose,
  onSubmit,
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    setReason('');
  }, [target?.userId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!target) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    onSubmit(target.userId, reason.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F1B18]/45 backdrop-blur-xs animate-fade-in">
      <div className="bg-surface-light dark:bg-surface-dark rounded-3xl max-w-md w-full border border-divider-light dark:border-divider-dark shadow-modal overflow-hidden animate-scale-in">
        {/* Header */}
        <div className="flex items-center justify-between p-4 px-5 border-b border-divider-light dark:border-divider-dark bg-orbi-oat/60 dark:bg-orbi-oat-dark/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-orbi-primary/12 text-orbi-primary flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB] leading-tight">
                Gửi Cảnh báo Vi phạm
              </h3>
              <p className="text-[11px] text-orbi-muted dark:text-[#9A9086]">Thông báo gửi trực tiếp thời gian thực</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-orbi-muted hover:text-orbi-ink dark:hover:text-[#F5F1EB] hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3.5 bg-orbi-oat dark:bg-orbi-oat-dark rounded-2xl border border-divider-light dark:border-divider-dark text-xs text-orbi-ink dark:text-[#F5F1EB]">
            Cảnh báo sẽ được chuyển tới tài khoản{' '}
            <strong className="text-orbi-primary">{target.fullName}</strong> (@{target.username}).
          </div>

          <div>
            <label className="block text-xs font-semibold text-orbi-ink dark:text-[#E7E3D9] mb-1.5">
              Lý do cảnh báo vi phạm:
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Nhập nội dung cảnh báo chi tiết..."
              rows={3}
              required
              className="w-full p-3 text-xs rounded-2xl border border-divider-light dark:border-divider-dark bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] placeholder:text-orbi-muted/70 focus:outline-none focus:ring-2 focus:ring-orbi-primary/25 resize-none"
            />
          </div>

          {/* Quick presets */}
          <div>
            <div className="text-[10px] font-semibold text-orbi-muted mb-1.5 uppercase tracking-wider">
              Chọn nhanh lý do mẫu:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_WARNINGS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setReason(p)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-orbi-oat hover:bg-orbi-oat-hover dark:bg-orbi-oat-dark dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#E7E3D9] border border-divider-light/70 dark:border-divider-dark transition-colors cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-divider-light dark:border-divider-dark">
            <Button variant="outline" size="sm" type="button" onClick={onClose} className="text-xs">
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={isPending || !reason.trim()}
              className="text-xs gap-1.5"
            >
              <Send className="w-3 h-3" />
              {isPending ? 'Đang gửi...' : 'Gửi cảnh báo'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
