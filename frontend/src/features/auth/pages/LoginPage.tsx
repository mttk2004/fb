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
      <div className="space-y-1">
        <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-orbi-ink dark:text-[#F5F1EB]">
          Chào mừng trở lại
        </h2>
        <p className="text-xs sm:text-sm text-orbi-muted dark:text-[#B5ABA1]">
          Đăng nhập bằng tên người dùng hoặc địa chỉ email của bạn.
        </p>
      </div>

      {isLocked && (
        <div className="p-3.5 rounded-2xl bg-[#FFDAD6]/70 dark:bg-rose-950/40 border border-[#F5B7B1] dark:border-rose-800 text-xs text-[#93000A] dark:text-rose-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 text-[#93000A] dark:text-rose-300 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-semibold block">Tài khoản đã bị tạm khóa</span>
            <span className="text-[11px] opacity-90 leading-relaxed block">
              Tài khoản này đã bị Quản trị viên vô hiệu hóa do vi phạm chính sách hoặc tiêu chuẩn cộng đồng. Mọi phiên đăng nhập hiện tại đã bị thu hồi.
            </span>
          </div>
        </div>
      )}

      {generalError && (
        <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#FFDAD6]/70 dark:bg-rose-950/40 border border-[#F5B7B1] dark:border-rose-900/50 text-[#93000A] dark:text-rose-200 text-xs animate-shake">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#93000A] dark:text-rose-300" />
          <div className="flex-1 font-medium">{generalError}</div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9] block mb-1.5">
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
            placeholder="username hoặc name@example.com"
            className={`w-full px-3.5 py-2.5 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/60 dark:placeholder-[#8E847A] text-sm transition-all focus:outline-hidden ${
              fieldErrors.username || fieldErrors.usernameOrEmail
                ? 'border border-[#93000A] focus:ring-2 focus:ring-[#93000A]/25 bg-[#FFDAD6]/20 dark:bg-rose-950/20'
                : 'border border-divider-light dark:border-divider-dark focus:ring-2 focus:ring-orbi-primary/25 focus:border-orbi-primary'
            }`}
          />
          {(fieldErrors.username || fieldErrors.usernameOrEmail) && (
            <p className="text-caption text-[#93000A] dark:text-rose-300 font-medium mt-1 animate-fade-in">
              {fieldErrors.username || fieldErrors.usernameOrEmail}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9]">
              Mật khẩu
            </label>
            <Link
              to="/forgot-password"
              className="text-caption text-orbi-primary hover:underline font-semibold"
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
              className={`w-full px-3.5 py-2.5 pr-10 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/60 dark:placeholder-[#8E847A] text-sm transition-all focus:outline-hidden ${
                fieldErrors.password
                  ? 'border border-[#93000A] focus:ring-2 focus:ring-[#93000A]/25 bg-[#FFDAD6]/20 dark:bg-rose-950/20'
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
          isLoading={loginMutation.isPending || googleLoginMutation.isPending}
          loadingText="Đang đăng nhập..."
          className="w-full mt-1"
        >
          Đăng nhập
        </Button>

        {/* Hoặc tiếp tục với Google */}
        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-divider-light dark:border-divider-dark"></div>
          <span className="flex-shrink mx-3 text-caption text-orbi-muted dark:text-[#9A9086] font-medium">
            hoặc tiếp tục với
          </span>
          <div className="flex-grow border-t border-divider-light dark:border-divider-dark"></div>
        </div>

        <div className="w-full flex justify-center">
          <GoogleLogin
            onSuccess={handleGoogleSuccess}
            onError={() => setGeneralError('Đăng nhập bằng Google thất bại. Vui lòng thử lại')}
            theme="outline"
            size="large"
            text="signin_with"
            shape="pill"
            width="384"
          />
        </div>

        {ENABLE_DEMO_LOGIN && (
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={fillQuickTestAccount}
              className="flex-1 py-1.5 px-3 rounded-full border border-divider-light dark:border-divider-dark bg-orbi-oat/70 dark:bg-orbi-oat-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-muted dark:text-[#B5ABA1] text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3 h-3 text-orbi-primary" />
              Điền nhanh kiettest
            </button>
            <button
              type="button"
              onClick={fillQuickAdminAccount}
              className="flex-1 py-1.5 px-3 rounded-full border border-divider-light dark:border-divider-dark bg-orbi-oat/70 dark:bg-orbi-oat-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-muted dark:text-[#B5ABA1] text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3 h-3 text-[#3C6753] dark:text-[#6EC299]" />
              Điền nhanh admin
            </button>
          </div>
        )}
      </form>

      <div className="pt-4 border-t border-divider-light dark:border-divider-dark text-center space-y-2.5">
        <p className="text-xs text-orbi-muted dark:text-[#9A9086]">
          Chưa có tài khoản trên Orbi?
        </p>
        <Link to="/register" className="block">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full font-semibold"
          >
            Tạo tài khoản mới
          </Button>
        </Link>
      </div>
    </div>
  );
};
