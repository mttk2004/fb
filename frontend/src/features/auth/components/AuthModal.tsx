import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { KeyRound, Sparkles, ArrowLeft, MailCheck } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { authApi } from '@/features/auth/api/authApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { toast } from 'sonner';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const { loginSuccess } = useAuthStore();
  const [mode, setMode] = useState<'login' | 'register' | 'verify' | 'forgot' | 'reset'>('login');
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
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

  const switchMode = (newMode: 'login' | 'register' | 'verify' | 'forgot' | 'reset') => {
    setMode(newMode);
    setFieldErrors({});
  };

  const handleApiError = (err: any, defaultMessage: string) => {
    const data = err.response?.data;
    const errorsList: Array<{ field?: string; reason?: string }> = data?.errors || [];

    if (Array.isArray(errorsList) && errorsList.length > 0) {
      const newErrors: Record<string, string> = {};
      const reasons: string[] = [];
      errorsList.forEach((e) => {
        if (e.field && e.reason) {
          newErrors[e.field] = e.reason;
          reasons.push(e.reason);
        }
      });
      if (Object.keys(newErrors).length > 0) {
        setFieldErrors(newErrors);
        toast.error(reasons.join('\n') || data?.message || defaultMessage);
        return;
      }
    }

    const msg = data?.message || defaultMessage;
    toast.error(msg);
  };

  const loginMutation = useMutation({
    mutationFn: (credentials: { username: string; password: string }) => authApi.login(credentials),
    onSuccess: (data) => {
      loginSuccess(data.tokens, data.profile);
      toast.success(`Chào mừng trở lại, ${data.profile.fullName || data.profile.username}!`);
      onClose();
    },
    onError: (err: any) => {
      handleApiError(err, 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
    },
  });

  const registerMutation = useMutation({
    mutationFn: () => authApi.register({ email, password, username, fullName }),
    onSuccess: (data) => {
      toast.success(data.message || 'Đăng ký thành công! Vui lòng nhập mã OTP.');
      switchMode('verify');
    },
    onError: (err: any) => {
      handleApiError(err, 'Đăng ký không thành công. Vui lòng kiểm tra lại thông tin.');
    },
  });

  const verifyMutation = useMutation({
    mutationFn: () => authApi.verifyEmail({ email: email || usernameOrEmail, otp }),
    onSuccess: () => {
      toast.success('Kích hoạt tài khoản thành công! Đang tự động đăng nhập...');
      // Tự động đăng nhập ngay sau khi kích hoạt tài khoản
      loginMutation.mutate({
        username: email || username,
        password,
      });
    },
    onError: (err: any) => {
      handleApiError(err, 'Mã OTP không đúng hoặc đã hết hạn.');
    },
  });

  const forgotPasswordMutation = useMutation({
    mutationFn: () => authApi.forgotPassword(email || usernameOrEmail),
    onSuccess: (data) => {
      toast.success(data.message || 'Mã OTP đã được gửi đến email của bạn.');
      switchMode('reset');
    },
    onError: (err: any) => {
      handleApiError(err, 'Không thể gửi mã khôi phục mật khẩu.');
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () =>
      authApi.resetPassword({
        email: email || usernameOrEmail,
        otp,
        newPassword: password,
      }),
    onSuccess: (data) => {
      toast.success(data.message || 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập.');
      switchMode('login');
    },
    onError: (err: any) => {
      handleApiError(err, 'Đặt lại mật khẩu thất bại. Vui lòng kiểm tra lại mã OTP.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    if (mode === 'login') {
      loginMutation.mutate({ username: usernameOrEmail, password });
    } else if (mode === 'register') {
      registerMutation.mutate();
    } else if (mode === 'verify') {
      verifyMutation.mutate();
    } else if (mode === 'forgot') {
      forgotPasswordMutation.mutate();
    } else if (mode === 'reset') {
      resetPasswordMutation.mutate();
    }
  };

  const fillQuickTestAccount = () => {
    setUsernameOrEmail('kiettest');
    setPassword('Password123!');
    toast.info('Đã điền tài khoản kiểm thử: kiettest / Password123!');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        mode === 'login'
          ? 'Đăng nhập vào Facebook Mini'
          : mode === 'register'
          ? 'Tạo tài khoản mới'
          : mode === 'verify'
          ? 'Xác thực kích hoạt tài khoản'
          : mode === 'forgot'
          ? 'Khôi phục mật khẩu'
          : 'Đặt lại mật khẩu mới'
      }
    >
      <form onSubmit={handleSubmit} className="p-4 space-y-3.5 text-xs">
        {mode === 'verify' && (
          <div className="space-y-3">
            <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900 flex items-start gap-2.5 text-blue-800 dark:text-blue-200">
              <MailCheck className="w-5 h-5 text-fb-primary shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-xs">Mã OTP đã được tạo cho email:</p>
                <p className="text-xs font-mono font-bold text-fb-primary">{email || usernameOrEmail}</p>
                <p className="text-caption text-slate-500 dark:text-slate-400">
                  (Trong môi trường Docker local, mã OTP được ghi tại log container <code>fb_mini_auth</code> hoặc lưu tại Redis)
                </p>
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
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
                }}
                placeholder="Ví dụ: 123456"
                className={`w-full px-3 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-center text-lg tracking-widest font-bold transition-colors ${
                  fieldErrors.otp
                    ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border-none focus:ring-1 focus:ring-fb-primary'
                }`}
              />
              {fieldErrors.otp && (
                <p className="text-caption text-rose-500 font-medium mt-1 text-center animate-fade-in">
                  {fieldErrors.otp}
                </p>
              )}
            </div>
          </div>
        )}

        {mode === 'register' && (
          <>
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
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
                className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                  fieldErrors.fullName
                    ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border-none focus:ring-1 focus:ring-fb-primary'
                }`}
              />
              {fieldErrors.fullName && (
                <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
                  {fieldErrors.fullName}
                </p>
              )}
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Tên người dùng (Username: chữ cái, số, gạch dưới, tối thiểu 4 ký tự)
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  clearFieldError('username');
                }}
                placeholder="Ví dụ: nguyen_a"
                className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                  fieldErrors.username
                    ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border-none focus:ring-1 focus:ring-fb-primary'
                }`}
              />
              {fieldErrors.username && (
                <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
                  {fieldErrors.username}
                </p>
              )}
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Email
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
                className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                  fieldErrors.email
                    ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border-none focus:ring-1 focus:ring-fb-primary'
                }`}
              />
              {fieldErrors.email && (
                <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
                  {fieldErrors.email}
                </p>
              )}
            </div>
          </>
        )}

        {mode === 'login' && (
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Email hoặc Tên đăng nhập
            </label>
            <input
              type="text"
              required
              value={usernameOrEmail}
              onChange={(e) => {
                setUsernameOrEmail(e.target.value);
                clearFieldError('username');
                clearFieldError('usernameOrEmail');
              }}
              placeholder="kiettest hoặc name@example.com"
              className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.username || fieldErrors.usernameOrEmail
                  ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                  : 'border-none focus:ring-1 focus:ring-fb-primary'
              }`}
            />
            {(fieldErrors.username || fieldErrors.usernameOrEmail) && (
              <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
                {fieldErrors.username || fieldErrors.usernameOrEmail}
              </p>
            )}
          </div>
        )}

        {(mode === 'login' || mode === 'register') && (
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Mật khẩu {mode === 'register' && '(Ít nhất 8 ký tự gồm chữ và số)'}
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError('password');
              }}
              placeholder="••••••••"
              className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.password
                  ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                  : 'border-none focus:ring-1 focus:ring-fb-primary'
              }`}
            />
            {fieldErrors.password && (
              <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
                {fieldErrors.password}
              </p>
            )}
            {mode === 'login' && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-caption text-fb-primary hover:underline font-semibold"
                >
                  Quên mật khẩu?
                </button>
              </div>
            )}
          </div>
        )}

        {mode === 'forgot' && (
          <div className="space-y-3">
            <p className="text-body-sm text-slate-600 dark:text-slate-300">
              Nhập email tài khoản của bạn để nhận mã OTP đặt lại mật khẩu.
            </p>
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Địa chỉ Email
              </label>
              <input
                type="email"
                required
                value={email || usernameOrEmail}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setUsernameOrEmail(e.target.value);
                  clearFieldError('email');
                }}
                placeholder="name@example.com"
                className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                  fieldErrors.email
                    ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border-none focus:ring-1 focus:ring-fb-primary'
                }`}
              />
              {fieldErrors.email && (
                <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
                  {fieldErrors.email}
                </p>
              )}
            </div>
          </div>
        )}

        {mode === 'reset' && (
          <div className="space-y-3">
            <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900 text-blue-800 dark:text-blue-200">
              <p className="font-semibold text-xs">Mã OTP đã được gửi đến email:</p>
              <p className="text-xs font-mono font-bold text-fb-primary">{email || usernameOrEmail}</p>
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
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
                }}
                placeholder="Ví dụ: 123456"
                className={`w-full px-3 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-center text-lg tracking-widest font-bold transition-colors ${
                  fieldErrors.otp
                    ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border-none focus:ring-1 focus:ring-fb-primary'
                }`}
              />
              {fieldErrors.otp && (
                <p className="text-caption text-rose-500 font-medium mt-1 text-center animate-fade-in">
                  {fieldErrors.otp}
                </p>
              )}
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Mật khẩu mới (Tối thiểu 8 ký tự gồm chữ và số)
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
                placeholder="••••••••"
                className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                  fieldErrors.password
                    ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border-none focus:ring-1 focus:ring-fb-primary'
                }`}
              />
              {fieldErrors.password && (
                <p className="text-caption text-rose-500 font-medium mt-1 animate-fade-in">
                  {fieldErrors.password}
                </p>
              )}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={
            loginMutation.isPending ||
            registerMutation.isPending ||
            verifyMutation.isPending ||
            forgotPasswordMutation.isPending ||
            resetPasswordMutation.isPending
          }
          className="w-full py-2.5 rounded-lg bg-fb-primary hover:bg-fb-primary-hover text-white font-bold text-sm shadow-sm transition-colors mt-2"
        >
          {loginMutation.isPending ||
          registerMutation.isPending ||
          verifyMutation.isPending ||
          forgotPasswordMutation.isPending ||
          resetPasswordMutation.isPending
            ? 'Đang xử lý...'
            : mode === 'login'
            ? 'Đăng nhập'
            : mode === 'register'
            ? 'Tạo tài khoản'
            : mode === 'verify'
            ? 'Xác thực & Hoàn tất'
            : mode === 'forgot'
            ? 'Gửi mã xác nhận'
            : 'Đặt lại mật khẩu'}
        </button>

        {mode === 'login' && (
          <button
            type="button"
            onClick={fillQuickTestAccount}
            className="w-full py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            Dùng thử nhanh tài khoản có sẵn (kiettest)
          </button>
        )}

        <div className="text-center pt-2 border-t border-divider-light/60 dark:border-divider-dark">
          {mode === 'login' ? (
            <p className="text-slate-600 dark:text-slate-400">
              Chưa có tài khoản?{' '}
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="text-fb-primary font-semibold hover:underline"
              >
                Đăng ký ngay
              </button>
            </p>
          ) : mode === 'register' ? (
            <p className="text-slate-600 dark:text-slate-400">
              Đã có tài khoản?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-fb-primary font-semibold hover:underline"
              >
                Đăng nhập
              </button>
            </p>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center justify-center gap-1 mx-auto"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Quay lại đăng nhập
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
};
