import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { GoogleLogin, CredentialResponse } from '@react-oauth/google';
import { Sparkles, Eye, EyeOff, ShieldCheck, AlertTriangle, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ENABLE_DEMO_LOGIN } from '@/config/env';
import { authApi } from '@/features/auth/api/authApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/';
  const isLocked = searchParams.get('locked') === 'true';

  const { loginSuccess } = useAuthStore();
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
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

  const loginMutation = useMutation({
    mutationFn: (credentials: { username: string; password: string }) => authApi.login(credentials),
    onSuccess: (data) => {
      loginSuccess(data.tokens, data.profile);
      const targetUrl = data.profile.role === 'ROLE_ADMIN' ? '/admin' : redirectUrl;
      navigate(targetUrl, { replace: true });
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

      setGeneralError(data?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại tài khoản hoặc mật khẩu.');
    },
  });

  const googleLoginMutation = useMutation({
    mutationFn: (idToken: string) => authApi.loginWithGoogle(idToken),
    onSuccess: (data) => {
      loginSuccess(data.tokens, data.profile);
      const targetUrl = data.profile.role === 'ROLE_ADMIN' ? '/admin' : redirectUrl;
      navigate(targetUrl, { replace: true });
    },
    onError: (err: any) => {
      const data = err.response?.data;
      setGeneralError(data?.message || 'Đăng nhập bằng Google thất bại. Vui lòng thử lại.');
    },
  });

  const handleGoogleSuccess = (credentialResponse: CredentialResponse) => {
    if (credentialResponse.credential) {
      googleLoginMutation.mutate(credentialResponse.credential);
    } else {
      setGeneralError('Không nhận được thông tin xác thực từ Google');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    const errors: Record<string, string> = {};

    if (!usernameOrEmail.trim()) {
      errors.usernameOrEmail = 'Vui lòng nhập email hoặc tên đăng nhập';
    }
    if (!password) {
      errors.password = 'Vui lòng nhập mật khẩu';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    loginMutation.mutate({ username: usernameOrEmail.trim(), password });
  };

  const isFormComplete = Boolean(usernameOrEmail.trim() && password);
  const isSubmitDisabled = !isFormComplete || loginMutation.isPending;

  const fillQuickAdminAccount = () => {
    setUsernameOrEmail('admin');
    setPassword('Admin@123456');
    setFieldErrors({});
    setGeneralError(null);
  };

  const fillQuickTestAccount = () => {
    setUsernameOrEmail('kiettest');
    setPassword('Password123!');
    setFieldErrors({});
    setGeneralError(null);
  };

  return (
    <div className="space-y-5">
      <div className="text-center space-y-1">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
          Đăng nhập
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Nhập thông tin tài khoản để truy cập vào hệ thống
        </p>
      </div>

      {isLocked && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-semibold block">Tài khoản đã bị tạm khóa</span>
            <span className="text-[11px] text-rose-600/90 dark:text-rose-400/90 leading-relaxed block">
              Tài khoản này đã bị Quản trị viên vô hiệu hóa do vi phạm chính sách hoặc tiêu chuẩn cộng đồng. Mọi phiên đăng nhập hiện tại đã bị thu hồi.
            </span>
          </div>
        </div>
      )}

      {generalError && (
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs animate-shake">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <div className="flex-1 font-medium">{generalError}</div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <div>
          <label className="font-semibold text-xs text-slate-700 dark:text-slate-300 block mb-1">
            Email hoặc Tên đăng nhập
          </label>
          <input
            type="text"
            required
            value={usernameOrEmail}
            onChange={(e) => {
              setUsernameOrEmail(e.target.value);
              clearFieldError('username', 'usernameOrEmail');
            }}
            placeholder="kiettest hoặc name@example.com"
            className={`w-full px-3.5 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs transition-colors ${
              fieldErrors.username || fieldErrors.usernameOrEmail
                ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
            }`}
          />
          {(fieldErrors.username || fieldErrors.usernameOrEmail) && (
            <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
              {fieldErrors.username || fieldErrors.usernameOrEmail}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="font-semibold text-xs text-slate-700 dark:text-slate-300">
              Mật khẩu
            </label>
            <Link
              to="/forgot-password"
              className="text-caption text-fb-primary hover:underline font-semibold"
            >
              Quên mật khẩu?
            </Link>
          </div>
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
          isLoading={loginMutation.isPending || googleLoginMutation.isPending}
          loadingText="Đang đăng nhập..."
          className="w-full mt-2"
        >
          Đăng nhập
        </Button>

        {/* Hoặc tiếp tục với Google */}
        <div className="relative flex py-1.5 items-center">
          <div className="flex-grow border-t border-divider-light/80 dark:border-divider-dark"></div>
          <span className="flex-shrink mx-3 text-caption text-slate-400 font-medium uppercase tracking-wider">
            hoặc
          </span>
          <div className="flex-grow border-t border-divider-light/80 dark:border-divider-dark"></div>
        </div>

        <div className="w-full flex justify-center">
          <GoogleLogin
            onSuccess={handleGoogleSuccess}
            onError={() => setGeneralError('Đăng nhập bằng Google thất bại. Vui lòng thử lại')}
            theme="outline"
            size="large"
            text="signin_with"
            shape="rectangular"
            width="384"
          />
        </div>

        {ENABLE_DEMO_LOGIN && (
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={fillQuickTestAccount}
              className="flex-1 py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3 h-3 text-slate-400" />
              Điền nhanh kiettest
            </button>
            <button
              type="button"
              onClick={fillQuickAdminAccount}
              className="flex-1 py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3 h-3 text-slate-400" />
              Điền nhanh admin
            </button>
          </div>
        )}
      </form>

      <div className="pt-4 border-t border-divider-light/80 dark:border-divider-dark text-center space-y-3">
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Chưa có tài khoản?
        </p>
        <Link to="/register">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
          >
            Tạo tài khoản mới
          </Button>
        </Link>
      </div>
    </div>
  );
};
