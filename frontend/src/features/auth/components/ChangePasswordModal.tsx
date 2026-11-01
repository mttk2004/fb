import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { KeyRound, Eye, EyeOff } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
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

  const clearFieldError = (...fields: string[]) => {
    setFieldErrors((prev) => {
      let hasChange = false;
      const next = { ...prev };
      fields.forEach((f) => {
        if (next[f]) {
          delete next[f];
          hasChange = true;
        }
      });
      return hasChange ? next : prev;
    });
  };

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
        if (Object.keys(newErrors).length > 0) {
          setFieldErrors(newErrors);
          return;
        }
      }
      toast.error(data?.message || 'Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu cũ.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!oldPassword.trim()) {
      errors.oldPassword = 'Vui lòng nhập mật khẩu cũ';
    }

    if (!newPassword) {
      errors.newPassword = 'Mật khẩu mới không được để trống';
    } else if (newPassword.length < 8) {
      errors.newPassword = 'Mật khẩu mới phải từ 8 đến 72 ký tự';
    } else if (!/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/.test(newPassword)) {
      errors.newPassword = 'Mật khẩu mới phải chứa ít nhất 1 chữ cái và 1 chữ số';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Vui lòng xác nhận mật khẩu mới';
    } else if (newPassword !== confirmPassword) {
      errors.confirmPassword = 'Mật khẩu xác nhận không khớp';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    changePasswordMutation.mutate({ oldPassword, newPassword });
  };

  const isFormComplete = Boolean(oldPassword.trim() && newPassword && confirmPassword);
  const isSubmitDisabled = !isFormComplete || changePasswordMutation.isPending;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Đổi mật khẩu" maxWidth="sm">
      <form onSubmit={handleSubmit} noValidate className="p-4 space-y-3.5 text-xs">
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
                clearFieldError('oldPassword');
              }}
              placeholder="••••••••"
              className={`w-full px-3 py-2 pr-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.oldPassword
                  ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                  : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
              }`}
            />
          </div>
          {fieldErrors.oldPassword && (
            <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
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
                clearFieldError('newPassword');
              }}
              placeholder="••••••••"
              className={`w-full px-3 py-2 pr-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.newPassword
                  ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                  : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
              }`}
            />
          </div>
          {fieldErrors.newPassword && (
            <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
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
                clearFieldError('confirmPassword');
              }}
              placeholder="••••••••"
              className={`w-full px-3 py-2 pr-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.confirmPassword
                  ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                  : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
              }`}
            />
          </div>
          {fieldErrors.confirmPassword && (
            <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
              {fieldErrors.confirmPassword}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="text-caption text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center gap-1 cursor-pointer"
          >
            {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}</span>
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-divider-light/60 dark:border-divider-dark">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={onClose}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={isSubmitDisabled}
            isLoading={changePasswordMutation.isPending}
            loadingText="Đang cập nhật..."
            leftIcon={<KeyRound className="w-3.5 h-3.5" />}
          >
            Đổi mật khẩu
          </Button>
        </div>
      </form>
    </Modal>
  );
};
