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
      <div className="text-center space-y-1">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
          Tạo tài khoản mới
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Nhanh chóng và dễ dàng kết nối với bạn bè
        </p>
      </div>

      {generalError && (
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs animate-shake">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <div className="flex-1 font-medium">{generalError}</div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <div>
          <label className="font-semibold text-xs text-slate-700 dark:text-slate-300 block mb-1">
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
            className={`w-full px-3.5 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs transition-colors ${
              fieldErrors.fullName
                ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
            }`}
          />
          {fieldErrors.fullName && (
            <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
              {fieldErrors.fullName}
            </p>
          )}
        </div>

        <div>
          <label className="font-semibold text-xs text-slate-700 dark:text-slate-300 block mb-1">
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
            className={`w-full px-3.5 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs transition-colors ${
              fieldErrors.username
                ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
            }`}
          />
          {fieldErrors.username && (
            <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
              {fieldErrors.username}
            </p>
          )}
        </div>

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

        <div>
          <label className="font-semibold text-xs text-slate-700 dark:text-slate-300 block mb-1">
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
              className={`w-full px-3.5 py-2.5 pr-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs transition-colors ${
                fieldErrors.password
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
          {fieldErrors.password && (
            <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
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
          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold mt-2"
        >
          Đăng ký
        </Button>
      </form>

      <div className="pt-4 border-t border-divider-light/80 dark:border-divider-dark text-center">
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Đã có tài khoản?{' '}
          <Link
            to="/login"
            className="text-fb-primary font-bold hover:underline"
          >
            Đăng nhập ngay
          </Link>
        </p>
      </div>
    </div>
  );
};
