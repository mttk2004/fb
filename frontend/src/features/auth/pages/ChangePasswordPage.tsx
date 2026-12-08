import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  KeyRound,
  Eye,
  EyeOff,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { authApi } from '@/features/auth/api/authApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';

const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
    />
  </svg>
);

export const ChangePasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, logout } = useAuthStore();

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Field validation and server error highlights (NO TOASTS)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  // Success countdown state
  const [isSuccess, setIsSuccess] = useState(false);
  const [countdown, setCountdown] = useState(3);

  // Fetch security info to detect Google OAuth accounts
  const {
    data: securityInfo,
    isLoading: isSecurityLoading,
    isError: isSecurityError,
    refetch: refetchSecurityInfo,
  } = useQuery({
    queryKey: ['auth', 'security-info'],
    queryFn: authApi.getSecurityInfo,
    staleTime: 60 * 1000,
  });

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

  const changePasswordMutation = useMutation({
    mutationFn: (payload: { oldPassword: string; newPassword: string }) =>
      authApi.changePassword(payload),
    onSuccess: () => {
      setIsSuccess(true);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFieldErrors({});
      setGeneralError(null);
      setCountdown(3);
    },
    onError: (err: any) => {
      const data = err.response?.data;
      const code = data?.code;
      const errorsList: Array<{ field?: string; reason?: string }> = data?.errors || [];

      // Highlight specific fields without toasts
      if (code === 1103) {
        setFieldErrors({ oldPassword: 'Mật khẩu hiện tại không chính xác' });
        return;
      }

      if (code === 1111) {
        setFieldErrors({ newPassword: 'Mật khẩu mới không được trùng với mật khẩu cũ' });
        return;
      }

      if (code === 1116) {
        setGeneralError('Tài khoản đăng nhập bằng Google không sử dụng mật khẩu.');
        return;
      }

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

      setGeneralError(data?.message || 'Đổi mật khẩu thất bại. Vui lòng kiểm tra lại thông tin.');
    },
  });

  // Countdown timer effect after success: redirect to /login after 3 seconds
  useEffect(() => {
    if (!isSuccess) return;

    if (countdown <= 0) {
      logout();
      navigate('/login', { replace: true });
      return;
    }

    const timer = setTimeout(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [isSuccess, countdown, logout, navigate]);

  const handleLoginImmediately = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    const errors: Record<string, string> = {};

    if (!oldPassword.trim()) {
      errors.oldPassword = 'Vui lòng nhập mật khẩu hiện tại';
    }

    if (!newPassword) {
      errors.newPassword = 'Mật khẩu mới không được để trống';
    } else if (newPassword.length < 8 || newPassword.length > 72) {
      errors.newPassword = 'Mật khẩu mới phải từ 8 đến 72 ký tự';
    } else if (!/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/.test(newPassword)) {
      errors.newPassword = 'Mật khẩu mới phải chứa ít nhất 1 chữ cái và 1 chữ số';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Vui lòng xác nhận mật khẩu mới';
    } else if (newPassword !== confirmPassword) {
      errors.confirmPassword = 'Mật khẩu xác nhận không khớp với mật khẩu mới';
    }

    if (oldPassword && newPassword && oldPassword === newPassword) {
      errors.newPassword = 'Mật khẩu mới không được trùng với mật khẩu hiện tại';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    changePasswordMutation.mutate({ oldPassword, newPassword });
  };

  const isAdmin = currentUser?.role === 'ROLE_ADMIN';
  const homePath = isAdmin ? '/admin' : '/';
  const isGoogleAccount = securityInfo?.authProvider?.toUpperCase() === 'GOOGLE' || securityInfo?.hasPassword === false;
  const isFormComplete = Boolean(oldPassword.trim() && newPassword && confirmPassword);
  const isSubmitDisabled = !isFormComplete || changePasswordMutation.isPending;

  return (
    <div className="space-y-5 max-w-2xl mx-auto pb-8">
      {/* Page Title & Privacy Tabs (Orbi Privacy & Security) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-orbi-ink dark:text-[#F5F1EB] hover:text-orbi-primary transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại</span>
          </button>
          <span className="text-xs font-semibold text-orbi-muted dark:text-[#9A9086]">
            Cài đặt tài khoản
          </span>
        </div>

        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-orbi-ink dark:text-[#F5F1EB]">
            {isAdmin ? 'Đổi mật khẩu Quản trị viên' : 'Quyền riêng tư & Bảo mật'}
          </h1>
          <p className="text-xs sm:text-sm text-orbi-muted dark:text-[#B5ABA1]">
            {isAdmin
              ? 'Cập nhật mật khẩu đăng nhập cho tài khoản quản trị hệ thống.'
              : 'Quản lý tài khoản bị chặn và cập nhật mật khẩu đăng nhập của bạn.'}
          </p>
        </div>

        {/* Pill Tabs (chỉ hiển thị cho user thường vì Admin không dùng danh sách chặn) */}
        {!isAdmin && (
          <div className="flex items-center gap-2 pb-3 border-b border-divider-light dark:border-divider-dark">
            <button
              type="button"
              onClick={() => navigate('/settings/blocking')}
              className="px-4 py-1.5 rounded-full text-xs font-semibold bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover transition-colors cursor-pointer"
            >
              Danh sách chặn
            </button>
            <button
              type="button"
              className="px-4 py-1.5 rounded-full text-xs font-semibold bg-orbi-primary text-white shadow-xs cursor-pointer"
            >
              Đổi mật khẩu
            </button>
          </div>
        )}
      </div>

      {/* Main Card */}
      <div className="bg-surface-light dark:bg-surface-dark rounded-3xl shadow-card border border-divider-light dark:border-divider-dark p-6 sm:p-8 animate-scale-in">
        {/* Loading Skeleton */}
        {isSecurityLoading ? (
          <div className="space-y-4 py-2">
            <Skeleton className="h-4 w-1/3 mx-auto" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        ) : isSecurityError ? (
          <div className="p-6 rounded-2xl bg-[#FFDAD6]/60 dark:bg-rose-950/30 border border-[#F5B7B1] dark:border-rose-900/50 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-[#93000A] dark:text-rose-300 mx-auto" />
            <p className="text-xs text-[#93000A] dark:text-rose-200 font-medium">
              Không thể tải thông tin xác thực tài khoản. Vui lòng thử lại.
            </p>
            <Button size="sm" variant="secondary" onClick={() => refetchSecurityInfo()}>
              Tải lại
            </Button>
          </div>
        ) : isSuccess ? (
          /* Success State with 3-second live countdown */
          <div className="space-y-5 text-center py-2 animate-fade-in">
            <div className="w-16 h-16 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#3C6753] dark:text-[#6EC299] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-orbi-ink dark:text-[#F5F1EB]">
                Đổi mật khẩu thành công!
              </h2>
              <p className="text-xs text-orbi-muted dark:text-[#B5ABA1] leading-relaxed">
                Mật khẩu tài khoản của bạn đã được cập nhật an toàn. Mọi phiên đăng nhập cũ trên các thiết bị khác đã được vô hiệu hóa.
              </p>
            </div>

            {/* Live countdown notice */}
            <div className="p-4 rounded-2xl bg-[#D8EDE1]/65 dark:bg-[#1F372B]/50 border border-[#3C6753]/25 text-[#1E4634] dark:text-[#A9D7BE] space-y-2">
              <div className="text-xs font-semibold flex items-center justify-center gap-1.5">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#3C6753] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#3C6753]"></span>
                </span>
                <span>
                  Bạn sẽ được chuyển hướng đến trang đăng nhập trong{' '}
                  <span className="font-bold font-mono text-sm px-1.5 py-0.5 rounded bg-surface-light/80 dark:bg-surface-dark/60">
                    {countdown}
                  </span>{' '}
                  giây...
                </span>
              </div>

              <div className="w-full bg-[#3C6753]/20 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-[#3C6753] dark:bg-[#6EC299] h-full transition-all duration-1000 ease-linear rounded-full"
                  style={{ width: `${(countdown / 3) * 100}%` }}
                />
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={handleLoginImmediately}
              className="w-full font-semibold"
            >
              Đăng nhập ngay
            </Button>
          </div>
        ) : isGoogleAccount ? (
          /* Google OAuth Account View: traditional password disabled */
          <div className="space-y-5 py-2 animate-fade-in">
            <div className="p-4 rounded-2xl bg-[#D6EFFA]/65 dark:bg-sky-950/40 border border-[#B0DDF0] dark:border-sky-800/60 space-y-3">
              <div className="flex items-center gap-2.5 text-[#003547] dark:text-sky-100 font-semibold text-xs">
                <GoogleIcon className="w-5 h-5 flex-shrink-0" />
                <span>Tài khoản đăng nhập bằng Google</span>
              </div>
              <p className="text-xs text-[#003547]/90 dark:text-sky-200 leading-relaxed">
                Tài khoản của bạn (<span className="font-semibold">{securityInfo?.email || currentUser?.username}</span>) được liên kết và bảo vệ an toàn thông qua Google OAuth 2.0.
              </p>
              <div className="text-caption text-orbi-muted dark:text-[#B5ABA1] bg-surface-light/80 dark:bg-surface-dark/70 p-3 rounded-xl border border-divider-light/60 dark:border-divider-dark">
                Hệ thống không lưu trữ mật khẩu cục bộ cho tài khoản này. Để thay đổi mật khẩu hoặc quản lý xác thực 2 bước (2FA), vui lòng truy cập trang Quản lý Tài khoản Google.
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <a
                href="https://myaccount.google.com/security"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-orbi-primary hover:bg-orbi-primary-hover text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Quản lý bảo mật trên Google</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>

              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => navigate(homePath)}
                className="w-full text-xs font-semibold"
              >
                {isAdmin ? 'Về bảng điều khiển' : 'Về trang chủ'}
              </Button>
            </div>
          </div>
        ) : (
          /* Standard Local Password Form */
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* General Inline Error Alert (NO TOASTS) */}
            {generalError && (
              <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#FFDAD6]/70 dark:bg-rose-950/40 border border-[#F5B7B1] dark:border-rose-900/50 text-[#93000A] dark:text-rose-200 text-xs animate-shake">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-[#93000A] dark:text-rose-300" />
                <div className="flex-1 font-medium">{generalError}</div>
              </div>
            )}

            {/* Old Password Input */}
            <div>
              <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9] block mb-1.5">
                Mật khẩu hiện tại
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={oldPassword}
                  onChange={(e) => {
                    setOldPassword(e.target.value);
                    clearFieldError('oldPassword');
                  }}
                  placeholder="••••••••"
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] text-sm transition-all focus:outline-hidden ${
                    fieldErrors.oldPassword
                      ? 'border-2 border-[#93000A] focus:ring-2 focus:ring-[#93000A]/25'
                      : 'border border-divider-light dark:border-divider-dark focus:ring-2 focus:ring-orbi-primary/25 focus:border-orbi-primary'
                  }`}
                />
              </div>
              {fieldErrors.oldPassword && (
                <p className="text-caption text-[#93000A] dark:text-rose-300 font-medium mt-1 animate-fade-in flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 flex-shrink-0" />
                  <span>{fieldErrors.oldPassword}</span>
                </p>
              )}
            </div>

            {/* New Password Input */}
            <div>
              <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9] block mb-1.5">
                Mật khẩu mới <span className="font-normal text-orbi-muted dark:text-[#9A9086]">(Tối thiểu 8 ký tự, gồm chữ và số)</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    clearFieldError('newPassword');
                  }}
                  placeholder="••••••••"
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] text-sm transition-all focus:outline-hidden ${
                    fieldErrors.newPassword
                      ? 'border-2 border-[#93000A] focus:ring-2 focus:ring-[#93000A]/25'
                      : 'border border-divider-light dark:border-divider-dark focus:ring-2 focus:ring-orbi-primary/25 focus:border-orbi-primary'
                  }`}
                />
              </div>
              {fieldErrors.newPassword && (
                <p className="text-caption text-[#93000A] dark:text-rose-300 font-medium mt-1 animate-fade-in flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 flex-shrink-0" />
                  <span>{fieldErrors.newPassword}</span>
                </p>
              )}
            </div>

            {/* Confirm Password Input */}
            <div>
              <label className="font-semibold text-xs text-orbi-ink dark:text-[#E7E3D9] block mb-1.5">
                Xác nhận mật khẩu mới
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    clearFieldError('confirmPassword');
                  }}
                  placeholder="••••••••"
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-surface-light dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] text-sm transition-all focus:outline-hidden ${
                    fieldErrors.confirmPassword
                      ? 'border-2 border-[#93000A] focus:ring-2 focus:ring-[#93000A]/25'
                      : 'border border-divider-light dark:border-divider-dark focus:ring-2 focus:ring-orbi-primary/25 focus:border-orbi-primary'
                  }`}
                />
              </div>
              {fieldErrors.confirmPassword && (
                <p className="text-caption text-[#93000A] dark:text-rose-300 font-medium mt-1 animate-fade-in flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 flex-shrink-0" />
                  <span>{fieldErrors.confirmPassword}</span>
                </p>
              )}
            </div>

            {/* Show/Hide Password Toggle */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-caption text-orbi-muted hover:text-orbi-ink dark:hover:text-[#F5F1EB] flex items-center gap-1.5 cursor-pointer select-none font-medium"
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}</span>
              </button>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 space-y-2.5">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isSubmitDisabled}
                isLoading={changePasswordMutation.isPending}
                loadingText="Đang cập nhật mật khẩu..."
                leftIcon={<KeyRound className="w-4 h-4" />}
                className="w-full font-semibold"
              >
                Đổi mật khẩu
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => navigate(homePath)}
                className="w-full text-xs font-semibold"
              >
                {isAdmin ? 'Hủy và quay về bảng điều khiển' : 'Hủy và quay về trang chủ'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
