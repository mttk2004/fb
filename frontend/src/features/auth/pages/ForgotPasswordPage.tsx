import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { authApi } from '@/features/auth/api/authApi';
import { toast } from 'sonner';

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const forgotPasswordMutation = useMutation({
    mutationFn: () => authApi.forgotPassword(email.trim()),
    onSuccess: (data) => {
      toast.success(data.message || 'Mã OTP khôi phục mật khẩu đã được gửi đến email của bạn.');
      navigate(`/reset-password?email=${encodeURIComponent(email.trim())}`);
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

      toast.error(data?.message || 'Không thể gửi mã khôi phục mật khẩu. Vui lòng thử lại sau.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!email.trim()) {
      errors.email = 'Vui lòng nhập địa chỉ email';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Email không đúng định dạng (ví dụ: name@example.com)';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    forgotPasswordMutation.mutate();
  };

  const isFormComplete = Boolean(email.trim());
  const isSubmitDisabled = !isFormComplete || forgotPasswordMutation.isPending;

  return (
    <div className="space-y-5">
      <div className="text-center space-y-1">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
          Khôi phục mật khẩu
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Nhập email tài khoản của bạn để nhận mã OTP đặt lại mật khẩu
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <div>
          <label className="font-semibold text-xs text-slate-700 dark:text-slate-300 block mb-1">
            Địa chỉ Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearFieldError('email');
            }}
            placeholder="name@example.com"
            className={`w-full px-3.5 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs transition-colors ${
              fieldErrors.email
                ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
            }`}
          />
          {fieldErrors.email && (
            <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={isSubmitDisabled}
          isLoading={forgotPasswordMutation.isPending}
          loadingText="Đang gửi mã..."
          className="w-full mt-2"
        >
          Gửi mã xác nhận
        </Button>
      </form>

      <div className="pt-4 border-t border-divider-light/80 dark:border-divider-dark text-center">
        <Link
          to="/login"
          className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 inline-flex items-center gap-1 font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay lại trang Đăng nhập
        </Link>
      </div>
    </div>
  );
};
