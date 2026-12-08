import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff, ArrowLeft, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { authApi } from '@/features/auth/api/authApi';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  const clearFieldError = (...fields: string[]) => {
    setGeneralError(null);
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

  const registerMutation = useMutation({
    mutationFn: () =>
      authApi.register({
        email: email.trim(),
        password,
        username: username.trim(),
        fullName: fullName.trim(),
      }),
    onSuccess: () => {
      navigate(`/verify?email=${encodeURIComponent(email.trim())}`);
    },
    onError: (err: any) => {
      const data = err.response?.data;
      const errorsList: Array<{ field?: string; reason?: string }> = data?.errors || [];

      if (Array.isArray(errorsList) && errorsList.length > 0) {
        const newErrors: Record<string, string> = {};
        errorsList.forEach((e) => {
          if (e.field && e.reason) {
            newErrors[e.field] = e.reason;
          }
        });
        if (Object.keys(newErrors).length > 0) {
          setFieldErrors(newErrors);
          return;
        }
      }

      setGeneralError(data?.message || 'Đăng ký không thành công. Vui lòng kiểm tra lại thông tin.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    const errors: Record<string, string> = {};

    if (!fullName.trim()) {
      errors.fullName = 'Họ và tên không được để trống';
    }
    if (!username.trim()) {
      errors.username = 'Tên đăng nhập không được để trống';
    } else if (username.trim().length < 4) {
      errors.username = 'Tên đăng nhập phải có ít nhất 4 ký tự';
    } else if (!/^[a-zA-Z0-9_]+$/.test(username.trim())) {
      errors.username = 'Tên đăng nhập chỉ được chứa chữ cái, chữ số và dấu gạch dưới';
    }
    if (!email.trim()) {
      errors.email = 'Email không được để trống';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Email không đúng định dạng (ví dụ: name@example.com)';
    }
    if (!password) {
      errors.password = 'Mật khẩu không được để trống';
    } else if (password.length < 8) {
      errors.password = 'Mật khẩu phải từ 8 đến 72 ký tự';
    } else if (!/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/.test(password)) {
      errors.password = 'Mật khẩu phải chứa ít nhất 1 chữ cái và 1 chữ số';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    registerMutation.mutate();
  };

  const isFormComplete = Boolean(
    fullName.trim() && username.trim() && email.trim() && password
  );
  const isSubmitDisabled = !isFormComplete || registerMutation.isPending;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-orbi-ink dark:text-[#F5F1EB]">
          Tạo tài khoản mới
        </h2>
        <p className="text-xs sm:text-sm text-orbi-muted dark:text-[#B5ABA1]">
          Tham gia vòng kết nối Orbi chỉ trong vài bước đơn giản.
        </p>
      </div>

      {generalError && (
        <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#FFDAD6]/70 dark:bg-rose-950/40 border border-[#F5B7B1] dark:border-rose-900/50 text-[#93000A] dark:text-rose-200 text-xs animate-shake">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#93000A] dark:text-rose-300" />
          <div className="flex-1 font-medium">{generalError}</div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <div>
          <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9] block mb-1">
            Họ và tên
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              clearFieldError('fullName');
            }}
            placeholder="Ví dụ: Nguyễn Văn A"
            className={`w-full px-3.5 py-2.5 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/60 text-sm transition-all focus:outline-hidden ${
              fieldErrors.fullName
                ? 'border border-[#93000A] focus:ring-2 focus:ring-[#93000A]/25'
                : 'border border-divider-light dark:border-divider-dark focus:ring-2 focus:ring-orbi-primary/25 focus:border-orbi-primary'
            }`}
          />
          {fieldErrors.fullName && (
            <p className="text-caption text-[#93000A] dark:text-rose-300 font-medium mt-1 animate-fade-in">
              {fieldErrors.fullName}
            </p>
          )}
        </div>

        <div>
          <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9] block mb-1">
            Tên người dùng (Username)
          </label>
          <input
            type="text"
            required
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              clearFieldError('username');
            }}
            placeholder="nguyen_a (tối thiểu 4 ký tự)"
            className={`w-full px-3.5 py-2.5 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/60 text-sm transition-all focus:outline-hidden ${
              fieldErrors.username
                ? 'border border-[#93000A] focus:ring-2 focus:ring-[#93000A]/25'
                : 'border border-divider-light dark:border-divider-dark focus:ring-2 focus:ring-orbi-primary/25 focus:border-orbi-primary'
            }`}
          />
          {fieldErrors.username && (
            <p className="text-caption text-[#93000A] dark:text-rose-300 font-medium mt-1 animate-fade-in">
              {fieldErrors.username}
            </p>
          )}
        </div>

        <div>
          <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9] block mb-1">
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

        <div>
          <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9] block mb-1">
            Mật khẩu (Tối thiểu 8 ký tự, gồm chữ và số)
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError('password');
              }}
              placeholder="••••••••"
              className={`w-full px-3.5 py-2.5 pr-10 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/60 text-sm transition-all focus:outline-hidden ${
                fieldErrors.password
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
          {fieldErrors.password && (
            <p className="text-caption text-[#93000A] dark:text-rose-300 font-medium mt-1 animate-fade-in">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={isSubmitDisabled}
          isLoading={registerMutation.isPending}
          loadingText="Đang tạo tài khoản..."
          className="w-full mt-2"
        >
          Đăng ký
        </Button>
      </form>

      <div className="pt-4 border-t border-divider-light dark:border-divider-dark text-center">
        <p className="text-xs text-orbi-muted dark:text-[#9A9086]">
          Đã có tài khoản?{' '}
          <Link
            to="/login"
            className="text-orbi-primary font-bold hover:underline"
          >
            Đăng nhập ngay
          </Link>
        </p>
      </div>
    </div>
  );
};
