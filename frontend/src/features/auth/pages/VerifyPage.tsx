import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { MailCheck, ArrowLeft, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { authApi } from '@/features/auth/api/authApi';

export const VerifyPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialEmail = searchParams.get('email') || '';

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (isSuccess && countdown > 0) {
      timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    } else if (isSuccess && countdown === 0) {
      navigate('/login');
    }
    return () => clearTimeout(timer);
  }, [isSuccess, countdown, navigate]);

  const clearFieldError = (field: string) => {
    setGeneralError(null);
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const verifyMutation = useMutation({
    mutationFn: () => authApi.verifyEmail({ email: email.trim(), otp: otp.trim() }),
    onSuccess: () => {
      setIsSuccess(true);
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

      setGeneralError(data?.message || 'Mã OTP không đúng hoặc đã hết hạn.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    const errors: Record<string, string> = {};

    if (!email.trim()) {
      errors.email = 'Vui lòng nhập địa chỉ email';
    }
    if (!otp.trim()) {
      errors.otp = 'Vui lòng nhập mã OTP';
    } else if (!/^\d{6}$/.test(otp.trim())) {
      errors.otp = 'Mã OTP phải gồm đúng 6 chữ số';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    verifyMutation.mutate();
  };

  const isFormComplete = Boolean(email.trim() && otp.trim().length === 6);
  const isSubmitDisabled = !isFormComplete || verifyMutation.isPending;

  if (isSuccess) {
    return (
      <div className="space-y-5 text-center py-4 animate-fade-in">
        <div className="w-16 h-16 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#3C6753] dark:text-[#6EC299] flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-9 h-9" />
        </div>

        <div className="space-y-2">
          <h2 className="font-display text-xl font-bold text-orbi-ink dark:text-[#F5F1EB]">
            Kích hoạt tài khoản thành công!
          </h2>
          <p className="text-xs text-orbi-muted dark:text-[#B5ABA1] leading-relaxed">
            Tài khoản của bạn đã được xác thực an toàn. Bạn có thể đăng nhập và trải nghiệm Orbi ngay bây giờ.
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#D8EDE1]/60 dark:bg-[#1F372B]/50 border border-[#3C6753]/25 text-[#1E4634] dark:text-[#A9D7BE] text-xs font-semibold">
          Tự động chuyển về trang Đăng nhập trong {countdown} giây...
        </div>

        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={() => navigate('/login')}
          className="w-full"
        >
          Đăng nhập ngay
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-orbi-ink dark:text-[#F5F1EB]">
          Kích hoạt tài khoản
        </h2>
        <p className="text-xs sm:text-sm text-orbi-muted dark:text-[#B5ABA1]">
          Nhập mã OTP 6 chữ số được gửi đến hòm thư của bạn.
        </p>
      </div>

      {generalError && (
        <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#FFDAD6]/70 dark:bg-rose-950/40 border border-[#F5B7B1] dark:border-rose-900/50 text-[#93000A] dark:text-rose-200 text-xs animate-shake">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#93000A] dark:text-rose-300" />
          <div className="flex-1 font-medium">{generalError}</div>
        </div>
      )}

      <div className="p-3.5 bg-[#D6EFFA]/65 dark:bg-sky-950/40 rounded-2xl border border-[#B0DDF0] dark:border-sky-800/60 flex items-start gap-2.5 text-[#003547] dark:text-sky-100">
        <MailCheck className="w-5 h-5 text-[#003547] dark:text-sky-300 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs">
          <p className="font-semibold">Mã xác thực đã được gửi đến:</p>
          <p className="font-mono font-bold text-orbi-primary">{email || '(Chưa nhập email)'}</p>
          <p className="text-caption opacity-80">
            (Kiểm tra Inbox/Spam hoặc xem log container <code>orbi_auth</code> khi test local)
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {!initialEmail && (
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
              }}
              placeholder="name@example.com"
              className={`w-full px-3.5 py-2.5 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] text-sm transition-all focus:outline-hidden ${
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
        )}

        <div>
          <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9] block mb-1.5">
            Mã OTP (6 chữ số)
          </label>
          <input
            type="text"
            required
            maxLength={6}
            value={otp}
            onChange={(e) => {
              setOtp(e.target.value);
              clearFieldError('otp');
            }}
            placeholder="123456"
            className={`w-full px-3 py-3 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] font-mono text-center text-xl tracking-widest font-bold transition-all focus:outline-hidden ${
              fieldErrors.otp
                ? 'border border-[#93000A] focus:ring-2 focus:ring-[#93000A]/25'
                : 'border border-divider-light dark:border-divider-dark focus:ring-2 focus:ring-orbi-primary/25 focus:border-orbi-primary'
            }`}
          />
          {fieldErrors.otp && (
            <p className="text-caption text-[#93000A] dark:text-rose-300 font-medium mt-1 text-center animate-fade-in">
              {fieldErrors.otp}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={isSubmitDisabled}
          isLoading={verifyMutation.isPending}
          loadingText="Đang xác thực..."
          className="w-full mt-1"
        >
          Xác thực & Hoàn tất
        </Button>
      </form>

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
