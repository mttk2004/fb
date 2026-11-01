import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { MailCheck, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { authApi } from '@/features/auth/api/authApi';
import { toast } from 'sonner';

export const VerifyPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialEmail = searchParams.get('email') || '';

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (field: string) => {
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
      toast.success('Kích hoạt tài khoản thành công! Vui lòng đăng nhập để tiếp tục.');
      navigate('/login');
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

      toast.error(data?.message || 'Mã OTP không đúng hoặc đã hết hạn.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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

  return (
    <div className="space-y-5">
      <div className="text-center space-y-1">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
          Kích hoạt tài khoản
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Nhập mã OTP 6 chữ số được gửi đến hòm thư của bạn
        </p>
      </div>

      <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900 flex items-start gap-2.5 text-blue-800 dark:text-blue-200">
        <MailCheck className="w-5 h-5 text-fb-primary shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs">
          <p className="font-semibold">Mã xác thực đã được gửi đến:</p>
          <p className="font-mono font-bold text-fb-primary">{email || '(Chưa nhập email)'}</p>
          <p className="text-caption text-slate-500 dark:text-slate-400">
            (Kiểm tra Inbox/Spam hoặc xem log container <code>fb_mini_auth</code> khi test local)
          </p>
        </div>
      </div>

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

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={isSubmitDisabled}
          isLoading={verifyMutation.isPending}
          loadingText="Đang xác thực..."
          className="w-full mt-2"
        >
          Xác thực & Hoàn tất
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
