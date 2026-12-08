import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { authApi } from '@/features/auth/api/authApi';

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialEmail = searchParams.get('email') || '';

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    if (!isSuccess) return;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          navigate('/login');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isSuccess, navigate]);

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

  const resetPasswordMutation = useMutation({
    mutationFn: () =>
      authApi.resetPassword({
        email: email.trim(),
        otp: otp.trim(),
        newPassword: password,
      }),
    onSuccess: () => {
      setIsSuccess(true);
      setGeneralError(null);
    },
    onError: (err: any) => {
      const data = err.response?.data;
      const errorsList: Array<{ field?: string; reason?: string }> = data?.errors || [];

      if (Array.isArray(errorsList) && errorsList.length > 0) {
        const newErrors: Record<string, string> = {};
        errorsList.forEach((e) => {
          if (e.field && e.reason) {
            let fieldKey = e.field;
            if (fieldKey === 'newPassword') fieldKey = 'password';
            newErrors[fieldKey] = e.reason;
          }
        });
        if (Object.keys(newErrors).length > 0) {
          setFieldErrors(newErrors);
          return;
        }
      }

      setGeneralError(data?.message || 'Đặt lại mật khẩu thất bại. Vui lòng kiểm tra lại mã OTP.');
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
    if (!password) {
      errors.password = 'Mật khẩu mới không được để trống';
    } else if (password.length < 8) {
      errors.password = 'Mật khẩu mới phải từ 8 đến 72 ký tự';
    } else if (!/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/.test(password)) {
      errors.password = 'Mật khẩu mới phải chứa ít nhất 1 chữ cái và 1 chữ số';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    resetPasswordMutation.mutate();
  };

  const isFormComplete = Boolean(email.trim() && otp.trim().length === 6 && password);
  const isSubmitDisabled = !isFormComplete || resetPasswordMutation.isPending;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-orbi-ink dark:text-[#F5F1EB]">
          Đặt lại mật khẩu mới
        </h2>
        <p className="text-xs sm:text-sm text-orbi-muted dark:text-[#B5ABA1]">
          Nhập mã OTP đã nhận qua email và thiết lập mật khẩu mới.
        </p>
      </div>

      {generalError && (
        <div className="p-3 rounded-2xl bg-[#FFDAD6]/70 dark:bg-rose-950/40 border border-[#F5B7B1] dark:border-rose-900 text-[#93000A] dark:text-rose-200 text-xs animate-shake">
          {generalError}
        </div>
      )}

      {isSuccess ? (
        <div className="p-5 rounded-2xl bg-[#D8EDE1]/65 dark:bg-[#1F372B]/50 border border-[#3C6753]/25 text-center space-y-4 animate-scale-in">
          <div className="w-12 h-12 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#3C6753] dark:text-[#6EC299] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display text-base font-bold text-[#1E4634] dark:text-[#A9D7BE]">
              Đặt lại mật khẩu thành công!
            </h3>
            <p className="text-xs text-[#1E4634]/85 dark:text-[#A9D7BE]/85 leading-relaxed">
              Mật khẩu mới của bạn đã có hiệu lực. Hệ thống sẽ tự động chuyển về trang Đăng nhập sau{' '}
              <span className="font-bold font-mono">{countdown}s</span>...
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => navigate('/login')}
            className="w-full text-xs"
          >
            Đăng nhập ngay
          </Button>
        </div>
      ) : (
        <>
          {initialEmail && (
            <div className="p-3.5 bg-[#D6EFFA]/65 dark:bg-sky-950/40 rounded-2xl border border-[#B0DDF0] dark:border-sky-800/60 text-[#003547] dark:text-sky-100 text-xs">
              <p className="font-semibold">Mã OTP đã được gửi đến email:</p>
              <p className="font-mono font-bold text-orbi-primary mt-0.5">{email}</p>
            </div>
          )}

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
                    if (generalError) setGeneralError(null);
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
                Nhập mã OTP (6 chữ số)
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value);
                  clearFieldError('otp');
                  if (generalError) setGeneralError(null);
                }}
                placeholder="Ví dụ: 123456"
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

            <div>
              <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9] block mb-1.5">
                Mật khẩu mới (Tối thiểu 8 ký tự, gồm chữ và số)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearFieldError('password', 'newPassword');
                    if (generalError) setGeneralError(null);
                  }}
                  placeholder="••••••••"
                  className={`w-full px-3.5 py-2.5 pr-10 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] text-sm transition-all focus:outline-hidden ${
                    fieldErrors.password || fieldErrors.newPassword
                      ? 'border border-[#93000A] focus:ring-2 focus:ring-[#93000A]/25'
                      : 'border border-divider-light dark:border-divider-dark focus:ring-2 focus:ring-orbi-primary/25 focus:border-orbi-primary'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-orbi-muted hover:text-orbi-ink dark:hover:text-[#F5F1EB] transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {(fieldErrors.password || fieldErrors.newPassword) && (
                <p className="text-caption text-[#93000A] dark:text-rose-300 font-medium mt-1 animate-fade-in">
                  {fieldErrors.password || fieldErrors.newPassword}
                </p>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isSubmitDisabled}
              isLoading={resetPasswordMutation.isPending}
              loadingText="Đang đặt lại mật khẩu..."
              className="w-full mt-1"
            >
              Đặt lại mật khẩu
            </Button>
          </form>
        </>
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
