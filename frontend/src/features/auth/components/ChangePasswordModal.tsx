import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { KeyRound, Lock, Eye, EyeOff } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { authApi } from '@/features/auth/api/authApi';
import { toast } from 'sonner';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ isOpen, onClose }) => {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const changePasswordMutation = useMutation({
    mutationFn: (payload: { oldPassword: string; newPassword: string }) =>
      authApi.changePassword(payload),
    onSuccess: () => {
      toast.success('Đổi mật khẩu thành công!');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFieldErrors({});
      onClose();
    },
    onError: (err: any) => {
      const data = err.response?.data;
      const errorsList: Array<{ field?: string; reason?: string }> = data?.errors || [];
      if (Array.isArray(errorsList) && errorsList.length > 0) {
        const newErrors: Record<string, string> = {};
        errorsList.forEach((e) => {
          if (e.field && e.reason) newErrors[e.field] = e.reason;
        });
        setFieldErrors(newErrors);
        toast.error(errorsList.map((e) => e.reason).filter(Boolean).join('\n') || 'Đổi mật khẩu thất bại');
        return;
      }
      toast.error(data?.message || 'Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu cũ.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!oldPassword) {
      errors.oldPassword = 'Vui lòng nhập mật khẩu cũ';
    }

    if (!newPassword || newPassword.length < 8) {
      errors.newPassword = 'Mật khẩu mới phải có tối thiểu 8 ký tự';
    } else if (!/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/.test(newPassword)) {
      errors.newPassword = 'Mật khẩu phải chứa ít nhất 1 chữ cái và 1 chữ số';
    }

    if (newPassword !== confirmPassword) {
      errors.confirmPassword = 'Mật khẩu xác nhận không khớp';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    changePasswordMutation.mutate({ oldPassword, newPassword });
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Đổi mật khẩu" maxWidth="sm">
      <form onSubmit={handleSubmit} className="p-4 space-y-3.5 text-xs">
        <div>
          <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
            Mật khẩu hiện tại
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={oldPassword}
              onChange={(e) => {
                setOldPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, oldPassword: '' }));
              }}
              placeholder="••••••••"
              className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.oldPassword
                  ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500'
                  : 'border-none focus:ring-1 focus:ring-fb-primary'
              }`}
            />
          </div>
          {fieldErrors.oldPassword && (
            <p className="text-caption text-rose-500 font-medium mt-1">
              {fieldErrors.oldPassword}
            </p>
          )}
        </div>

        <div>
          <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
            Mật khẩu mới (Tối thiểu 8 ký tự, gồm chữ và số)
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, newPassword: '' }));
              }}
              placeholder="••••••••"
              className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.newPassword
                  ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500'
                  : 'border-none focus:ring-1 focus:ring-fb-primary'
              }`}
            />
          </div>
          {fieldErrors.newPassword && (
            <p className="text-caption text-rose-500 font-medium mt-1">
              {fieldErrors.newPassword}
            </p>
          )}
        </div>

        <div>
          <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
            Xác nhận mật khẩu mới
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
              }}
              placeholder="••••••••"
              className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.confirmPassword
                  ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500'
                  : 'border-none focus:ring-1 focus:ring-fb-primary'
              }`}
            />
          </div>
          {fieldErrors.confirmPassword && (
            <p className="text-caption text-rose-500 font-medium mt-1">
              {fieldErrors.confirmPassword}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="text-caption text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center gap-1"
          >
            {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}</span>
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-divider-light/60 dark:border-divider-dark">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={changePasswordMutation.isPending}
            className="px-4 py-2 rounded-lg bg-fb-primary text-white font-semibold text-xs hover:bg-fb-primary-hover disabled:opacity-50 transition-colors flex items-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{changePasswordMutation.isPending ? 'Đang cập nhật...' : 'Đổi mật khẩu'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
