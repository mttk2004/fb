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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-scale-in">
        {/* Header */}
        <div className="flex items-center justify-between p-4 px-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                Gửi Cảnh báo Vi phạm
              </h3>
              <p className="text-[11px] text-slate-400">Thông báo gửi trực tiếp thời gian thực</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3 bg-amber-50/70 dark:bg-amber-950/30 rounded-xl border border-amber-200/60 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300">
            Cảnh báo sẽ được chuyển tới tài khoản{' '}
            <strong className="text-amber-900 dark:text-amber-200">{target.fullName}</strong> (@{target.username}).
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Lý do cảnh báo vi phạm:
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Nhập nội dung cảnh báo chi tiết..."
              rows={3}
              required
              className="w-full p-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none"
            />
          </div>

          {/* Quick presets */}
          <div>
            <div className="text-[10px] font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
              Chọn nhanh lý do mẫu:
            </div>
            <div className="flex flex-wrap gap-1">
              {PRESET_WARNINGS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setReason(p)}
                  className="text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" type="button" onClick={onClose} className="text-xs">
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={isPending || !reason.trim()}
              className="text-xs gap-1.5 bg-amber-600 hover:bg-amber-700 border-none text-white"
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
