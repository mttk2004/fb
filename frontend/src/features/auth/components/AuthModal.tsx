import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Sparkles, ArrowLeft, MailCheck, Eye, EyeOff, RotateCw, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { ENABLE_DEMO_LOGIN } from '@/config/env';
import { authApi } from '@/features/auth/api/authApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { loginSuccess } = useAuthStore();
  const [mode, setMode] = useState<'login' | 'register' | 'verify' | 'forgot' | 'reset'>('login');
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [generalSuccess, setGeneralSuccess] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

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

  const switchMode = (newMode: 'login' | 'register' | 'verify' | 'forgot' | 'reset') => {
    setMode(newMode);
    setFieldErrors({});
    setGeneralError(null);
    setGeneralSuccess(null);
    setShowPassword(false);
  };

  const handleApiError = (err: any, defaultMessage: string) => {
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

    const msg = data?.message || defaultMessage;
    setGeneralError(msg);
  };

  const loginMutation = useMutation({
    mutationFn: (credentials: { username: string; password: string }) => authApi.login(credentials),
    onSuccess: (data) => {
      loginSuccess(data.tokens, data.profile);
      onClose();
      if (data.profile.role === 'ROLE_ADMIN') {
        navigate('/admin');
      }
    },
    onError: (err: any) => {
      handleApiError(err, 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
    },
  });

  const registerMutation = useMutation({
    mutationFn: () => authApi.register({ email: email.trim(), password, username: username.trim(), fullName: fullName.trim() }),
    onSuccess: () => {
      switchMode('verify');
      setResendCooldown(60);
      setGeneralSuccess('Đăng ký thành công! Vui lòng nhập mã OTP được gửi tới email để kích hoạt tài khoản.');
    },
    onError: (err: any) => {
      handleApiError(err, 'Đăng ký không thành công. Vui lòng kiểm tra lại thông tin.');
    },
  });

  const resendVerificationMutation = useMutation({
    mutationFn: () => authApi.resendVerification((email || usernameOrEmail).trim()),
    onSuccess: () => {
      setResendCooldown(60);
      setGeneralSuccess('Mã OTP mới đã được gửi đến email của bạn.');
    },
    onError: (err: any) => {
      handleApiError(err, 'Không thể gửi lại mã OTP. Vui lòng thử lại sau.');
    },
  });

  const verifyMutation = useMutation({
    mutationFn: () => authApi.verifyEmail({ email: (email || usernameOrEmail).trim(), otp: otp.trim() }),
    onSuccess: () => {
      setGeneralSuccess('Kích hoạt tài khoản thành công! Đang tự động đăng nhập...');
      loginMutation.mutate({
        username: (email || username).trim(),
        password,
      });
    },
    onError: (err: any) => {
      handleApiError(err, 'Mã OTP không đúng hoặc đã hết hạn.');
    },
  });

  const forgotPasswordMutation = useMutation({
    mutationFn: () => authApi.forgotPassword((email || usernameOrEmail).trim()),
    onSuccess: () => {
      switchMode('reset');
      setResendCooldown(60);
      setGeneralSuccess('Nếu email tồn tại trong hệ thống, chúng tôi sẽ gửi mã OTP xác nhận tới hộp thư của bạn.');
    },
    onError: (err: any) => {
      handleApiError(err, 'Không thể gửi mã khôi phục mật khẩu.');
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () =>
      authApi.resetPassword({
        email: (email || usernameOrEmail).trim(),
        otp: otp.trim(),
        newPassword: password,
      }),
    onSuccess: () => {
      switchMode('login');
      setGeneralSuccess('Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.');
    },
    onError: (err: any) => {
      handleApiError(err, 'Đặt lại mật khẩu thất bại. Vui lòng kiểm tra lại mã OTP.');
    },
  });

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (mode === 'login') {
      if (!usernameOrEmail.trim()) {
        errors.usernameOrEmail = 'Vui lòng nhập tên người dùng hoặc email';
      }
      if (!password) {
        errors.password = 'Vui lòng nhập mật khẩu';
      }
    } else if (mode === 'register') {
      if (!fullName.trim()) {
        errors.fullName = 'Họ và tên không được để trống';
      } else if (fullName.trim().length > 100) {
        errors.fullName = 'Họ và tên không được vượt quá 100 ký tự';
      }

      if (!username.trim()) {
        errors.username = 'Tên người dùng không được để trống';
      } else if (username.trim().length < 4 || username.trim().length > 30) {
        errors.username = 'Tên người dùng phải từ 4 đến 30 ký tự';
      } else if (!/^[a-zA-Z0-9._]+$/.test(username.trim())) {
        errors.username = 'Chỉ chấp nhận chữ cái, chữ số, dấu chấm (.) và gạch dưới (_)';
      }

      if (!email.trim()) {
        errors.email = 'Vui lòng nhập địa chỉ email';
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
    } else if (mode === 'verify') {
      if (!otp.trim()) {
        errors.otp = 'Vui lòng nhập mã OTP';
      } else if (!/^\d{6}$/.test(otp.trim())) {
        errors.otp = 'Mã OTP phải gồm đúng 6 chữ số';
      }
    } else if (mode === 'forgot') {
      const emailInput = (email || usernameOrEmail).trim();
      if (!emailInput) {
        errors.email = 'Vui lòng nhập địa chỉ email';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput)) {
        errors.email = 'Email không đúng định dạng (ví dụ: name@example.com)';
      }
    } else if (mode === 'reset') {
      const emailInput = (email || usernameOrEmail).trim();
      if (!emailInput) {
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
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return false;
    }

    setFieldErrors({});
    return true;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    setGeneralSuccess(null);
    if (!validateForm()) return;

    if (mode === 'login') {
      loginMutation.mutate({
        username: usernameOrEmail.trim(),
        password,
      });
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

  const isFormComplete =
    mode === 'login'
      ? Boolean(usernameOrEmail.trim() && password)
      : mode === 'register'
      ? Boolean(fullName.trim() && username.trim() && email.trim() && password)
      : mode === 'verify'
      ? Boolean(otp.trim().length === 6)
      : mode === 'forgot'
      ? Boolean((email || usernameOrEmail).trim())
      : Boolean((email || usernameOrEmail).trim() && otp.trim().length === 6 && password);

  const isLoading =
    loginMutation.isPending ||
    registerMutation.isPending ||
    verifyMutation.isPending ||
    forgotPasswordMutation.isPending ||
    resetPasswordMutation.isPending;

  const isSubmitDisabled = !isFormComplete || isLoading;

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
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        mode === 'login'
          ? 'Đăng nhập vào Orbi'
          : mode === 'register'
          ? 'Tạo tài khoản mới'
          : mode === 'verify'
          ? 'Xác thực kích hoạt tài khoản'
          : mode === 'forgot'
          ? 'Khôi phục mật khẩu'
          : 'Đặt lại mật khẩu mới'
      }
    >
      <form onSubmit={handleSubmit} noValidate className="p-4 space-y-3.5 text-xs">
        {generalError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2 animate-shake">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{generalError}</span>
          </div>
        )}

        {generalSuccess && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 text-xs flex items-center gap-2 animate-scale-in">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{generalSuccess}</span>
          </div>
        )}

        {mode === 'verify' && (
          <div className="space-y-3">
            <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900 flex items-start gap-2.5 text-blue-800 dark:text-blue-200">
              <MailCheck className="w-5 h-5 text-orbi-primary shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-xs">Mã OTP đã được tạo cho email:</p>
                <p className="text-xs font-mono font-bold text-orbi-primary">{email || usernameOrEmail}</p>
                <p className="text-caption text-slate-500 dark:text-slate-400">
                  (Kiểm tra hòm thư đến/spam hoặc log container <code>orbi_auth</code> nếu chạy local)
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
                    : 'border border-transparent focus:ring-1 focus:ring-orbi-primary'
                }`}
              />
              {fieldErrors.otp && (
                <p className="text-caption text-rose-500 font-medium mt-1 text-center animate-fade-in">
                  {fieldErrors.otp}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-500 dark:text-slate-400">
                Chưa nhận được mã?
              </span>
              <button
                type="button"
                disabled={resendCooldown > 0 || resendVerificationMutation.isPending}
                onClick={() => resendVerificationMutation.mutate()}
                className={`font-semibold flex items-center gap-1 transition-colors ${
                  resendCooldown > 0 || resendVerificationMutation.isPending
                    ? 'text-slate-400 dark:text-slate-500 cursor-not-allowed'
                    : 'text-orbi-primary hover:underline cursor-pointer'
                }`}
              >
                <RotateCw className={`w-3.5 h-3.5 ${resendVerificationMutation.isPending ? 'animate-spin' : ''}`} />
                {resendVerificationMutation.isPending
                  ? 'Đang gửi...'
                  : resendCooldown > 0
                  ? `Gửi lại sau (${resendCooldown}s)`
                  : 'Gửi lại mã OTP'}
              </button>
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
                    : 'border border-transparent focus:ring-1 focus:ring-orbi-primary'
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
                placeholder="Ví dụ: nguyen_a (tối thiểu 4 ký tự)"
                className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                  fieldErrors.username
                    ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border border-transparent focus:ring-1 focus:ring-orbi-primary'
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
                className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                  fieldErrors.email
                    ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border border-transparent focus:ring-1 focus:ring-orbi-primary'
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
                clearFieldError('username', 'usernameOrEmail');
              }}
              placeholder="kiettest hoặc name@example.com"
              className={`w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.username || fieldErrors.usernameOrEmail
                  ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                  : 'border border-transparent focus:ring-1 focus:ring-orbi-primary'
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
              Mật khẩu {mode === 'register' && '(Tối thiểu 8 ký tự, gồm chữ và số)'}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password', 'newPassword');
                }}
                placeholder="••••••••"
                className={`w-full px-3 py-2 pr-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                  fieldErrors.password || fieldErrors.newPassword
                    ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border border-transparent focus:ring-1 focus:ring-orbi-primary'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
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
            {mode === 'login' && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-caption text-orbi-primary hover:underline font-semibold"
                >
                  Quên mật khẩu?
                </button>
              </div>
            )}
          </div>
        )}

        {mode === 'forgot' && (
          <div className="space-y-3">
            <p className="text-body-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Nhập địa chỉ email tài khoản của bạn để nhận mã OTP khôi phục mật khẩu.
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
                    : 'border border-transparent focus:ring-1 focus:ring-orbi-primary'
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
              <p className="text-xs font-mono font-bold text-orbi-primary">{email || usernameOrEmail}</p>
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
                    : 'border border-transparent focus:ring-1 focus:ring-orbi-primary'
                }`}
              />
              {fieldErrors.otp && (
                <p className="text-caption text-rose-500 font-medium mt-1 text-center animate-fade-in">
                  {fieldErrors.otp}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-500 dark:text-slate-400">
                Chưa nhận được mã?
              </span>
              <button
                type="button"
                disabled={resendCooldown > 0 || forgotPasswordMutation.isPending}
                onClick={() => forgotPasswordMutation.mutate()}
                className={`font-semibold flex items-center gap-1 transition-colors ${
                  resendCooldown > 0 || forgotPasswordMutation.isPending
                    ? 'text-slate-400 dark:text-slate-500 cursor-not-allowed'
                    : 'text-orbi-primary hover:underline cursor-pointer'
                }`}
              >
                <RotateCw className={`w-3.5 h-3.5 ${forgotPasswordMutation.isPending ? 'animate-spin' : ''}`} />
                {forgotPasswordMutation.isPending
                  ? 'Đang gửi...'
                  : resendCooldown > 0
                  ? `Gửi lại sau (${resendCooldown}s)`
                  : 'Gửi lại mã OTP'}
              </button>
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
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
                  }}
                  placeholder="••••••••"
                  className={`w-full px-3 py-2 pr-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors ${
                    fieldErrors.password || fieldErrors.newPassword
                      ? 'border border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20 dark:bg-rose-950/20'
                      : 'border border-transparent focus:ring-1 focus:ring-orbi-primary'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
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
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={isSubmitDisabled}
          isLoading={isLoading}
          loadingText="Đang xử lý..."
          className="w-full mt-2"
        >
          {mode === 'login'
            ? 'Đăng nhập'
            : mode === 'register'
            ? 'Tạo tài khoản'
            : mode === 'verify'
            ? 'Xác thực & Hoàn tất'
            : mode === 'forgot'
            ? 'Gửi mã xác nhận'
            : 'Đặt lại mật khẩu'}
        </Button>

        {mode === 'login' && ENABLE_DEMO_LOGIN && (
          <div className="pt-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={fillQuickTestAccount}
                className="py-1.5 px-3 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:text-orbi-ink dark:hover:text-[#F5F1EB] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-divider-light dark:border-divider-dark"
              >
                <Sparkles className="w-3 h-3 text-orbi-primary" />
                <span>Test (kiettest)</span>
              </button>
              <button
                type="button"
                onClick={fillQuickAdminAccount}
                className="py-1.5 px-3 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:text-orbi-ink dark:hover:text-[#F5F1EB] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-divider-light dark:border-divider-dark"
              >
                <ShieldCheck className="w-3 h-3 text-[#3C6753] dark:text-[#6EC299]" />
                <span>Admin (admin)</span>
              </button>
            </div>
          </div>
        )}

        <div className="text-center pt-2 border-t border-divider-light/60 dark:border-divider-dark">
          {mode === 'login' ? (
            <p className="text-slate-600 dark:text-slate-400">
              Chưa có tài khoản?{' '}
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="text-orbi-primary font-semibold hover:underline cursor-pointer"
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
                className="text-orbi-primary font-semibold hover:underline cursor-pointer"
              >
                Đăng nhập
              </button>
            </p>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center justify-center gap-1 mx-auto cursor-pointer"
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
