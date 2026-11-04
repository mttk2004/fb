import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, MailCheck, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { authApi } from '@/features/auth/api/authApi';

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);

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
    onSuccess: () => {
      setIsSubmitted(true);
      setGeneralError(null);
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

      setGeneralError(data?.message || 'Không thể gửi mã khôi phục mật khẩu. Vui lòng thử lại sau.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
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

      {generalError && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs animate-shake">
          {generalError}
        </div>
      )}

      {isSubmitted ? (
        <div className="space-y-4 animate-scale-in">
          <div className="p-4 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200 space-y-2">
            <div className="flex items-center gap-2">
              <MailCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="font-semibold text-xs">Yêu cầu đã được tiếp nhận</span>
            </div>
            <p className="text-xs text-emerald-800/90 dark:text-emerald-300 leading-relaxed">
              Nếu email tồn tại trong hệ thống, chúng tôi sẽ gửi mã OTP xác nhận tới hộp thư của bạn.
            </p>
            <p className="text-xs font-mono font-medium text-emerald-700 dark:text-emerald-400 pt-1">
              {email.trim()}
            </p>
          </div>

          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={() => navigate(`/reset-password?email=${encodeURIComponent(email.trim())}`)}
            className="w-full gap-2"
          >
            Tiếp tục đặt lại mật khẩu
            <ArrowRight className="w-4 h-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setIsSubmitted(false);
              setEmail('');
            }}
            className="w-full text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
          >
            Nhập email khác
          </Button>
        </div>
      ) : (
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
                if (generalError) setGeneralError(null);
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
      )}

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
