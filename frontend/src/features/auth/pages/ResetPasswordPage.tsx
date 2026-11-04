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
      <div className="text-center space-y-1">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
          Đặt lại mật khẩu mới
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Nhập mã OTP đã nhận qua email và thiết lập mật khẩu mới
        </p>
      </div>

      {generalError && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs animate-shake">
          {generalError}
        </div>
      )}

      {isSuccess ? (
        <div className="p-5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 text-center space-y-4 animate-scale-in">
          <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-emerald-900 dark:text-emerald-200">
              Đặt lại mật khẩu thành công!
            </h3>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 leading-relaxed">
              Mật khẩu mới của bạn đã có hiệu lực. Hệ thống sẽ tự động chuyển về trang Đăng nhập sau{' '}
              <span className="font-bold font-mono text-emerald-900 dark:text-emerald-100">{countdown}s</span>...
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => navigate('/login')}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white border-none text-xs"
          >
            Đăng nhập ngay
          </Button>
        </div>
      ) : (
        <>
          {initialEmail && (
            <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900 text-blue-800 dark:text-blue-200 text-xs">
              <p className="font-semibold">Mã OTP đã được gửi đến email:</p>
              <p className="font-mono font-bold text-fb-primary">{email}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
            {!initialEmail && (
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
            )}

            <div>
              <label className="font-semibold text-xs text-slate-700 dark:text-slate-300 block mb-1">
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
                className={`w-full px-3 py-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-center text-xl tracking-widest font-bold transition-colors ${
                  fieldErrors.otp
                    ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
                }`}
              />
              {fieldErrors.otp && (
                <p className="text-caption text-rose-500 font-medium mt-1 text-center animate-fade-in">
                  {fieldErrors.otp}
                </p>
              )}
            </div>

            <div>
              <label className="font-semibold text-xs text-slate-700 dark:text-slate-300 block mb-1">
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
                  className={`w-full px-3.5 py-2.5 pr-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs transition-colors ${
                    fieldErrors.password || fieldErrors.newPassword
                      ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                      : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {(fieldErrors.password || fieldErrors.newPassword) && (
                <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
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
              className="w-full mt-2"
            >
              Đặt lại mật khẩu
            </Button>
          </form>
        </>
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
