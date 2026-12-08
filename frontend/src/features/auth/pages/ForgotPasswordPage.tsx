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
      <div className="space-y-1">
        <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-orbi-ink dark:text-[#F5F1EB]">
          Khôi phục mật khẩu
        </h2>
        <p className="text-xs sm:text-sm text-orbi-muted dark:text-[#B5ABA1]">
          Nhập email tài khoản của bạn để nhận mã OTP đặt lại mật khẩu.
        </p>
      </div>

      {generalError && (
        <div className="p-3 rounded-2xl bg-[#FFDAD6]/70 dark:bg-rose-950/40 border border-[#F5B7B1] dark:border-rose-900 text-[#93000A] dark:text-rose-200 text-xs animate-shake">
          {generalError}
        </div>
      )}

      {isSubmitted ? (
        <div className="space-y-4 animate-scale-in">
          <div className="p-4 rounded-2xl bg-[#D8EDE1]/65 dark:bg-[#1F372B]/50 border border-[#3C6753]/25 text-[#1E4634] dark:text-[#A9D7BE] space-y-2">
            <div className="flex items-center gap-2">
              <MailCheck className="w-5 h-5 text-[#3C6753] dark:text-[#6EC299] shrink-0" />
              <span className="font-semibold text-xs">Yêu cầu đã được tiếp nhận</span>
            </div>
            <p className="text-xs opacity-90 leading-relaxed">
              Nếu email tồn tại trong hệ thống, chúng tôi sẽ gửi mã OTP xác nhận tới hộp thư của bạn.
            </p>
            <p className="text-xs font-mono font-semibold pt-1">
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
            className="w-full text-xs"
          >
            Nhập email khác
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9] block mb-1.5">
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
              className={`w-full px-3.5 py-2.5 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/60 text-sm transition-all focus:outline-hidden ${
                fieldErrors.email
                  ? 'border border-[#93000A] focus:ring-2 focus:ring-[#93000A]/25'
                  : 'border border-divider-light dark:border-divider-dark focus:ring-2 focus:ring-orbi-primary/25 focus:border-orbi-primary'
              }`}
            />
            {fieldErrors.email && (
              <p className="text-caption text-[#93000A] dark:text-rose-300 font-medium mt-1 animate-fade-in">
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
            className="w-full mt-1"
          >
            Gửi mã xác nhận
          </Button>
        </form>
      )}

      <div className="pt-4 border-t border-divider-light dark:border-divider-dark text-center">
        <Link
          to="/login"
          className="text-xs text-orbi-muted hover:text-orbi-ink dark:hover:text-[#F5F1EB] inline-flex items-center gap-1 font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay lại trang Đăng nhập
        </Link>
      </div>
    </div>
  );
};
