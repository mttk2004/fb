import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Sparkles, ArrowLeft, MailCheck, Eye, EyeOff, RotateCw, ShieldCheck } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { authApi } from '@/features/auth/api/authApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { toast } from 'sonner';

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
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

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

  const switchMode = (newMode: 'login' | 'register' | 'verify' | 'forgot' | 'reset') => {
    setMode(newMode);
    setFieldErrors({});
    setShowPassword(false);
  };

  const handleApiError = (err: any, defaultMessage: string) => {
    const data = err.response?.data;
    const errorsList: Array<{ field?: string; reason?: string }> = data?.errors || [];

    if (Array.isArray(errorsList) && errorsList.length > 0) {
      const newErrors: Record<string, string> = {};
      errorsList.forEach((e) => {
        if (e.field && e.reason) {
          // Chuẩn hóa tên trường giữa backend DTO và state của frontend
          let fieldKey = e.field;
          if (fieldKey === 'newPassword') fieldKey = 'password';
          newErrors[fieldKey] = e.reason;
        }
      });
      if (Object.keys(newErrors).length > 0) {
        setFieldErrors(newErrors);
        // Hiển thị trực tiếp lỗi dưới từng ô input - Không bắn toast phiền toái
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
    onSuccess: (data) => {
      toast.success(data.message || 'Đăng ký thành công! Vui lòng nhập mã OTP.');
      switchMode('verify');
      setResendCooldown(60);
    },
    onError: (err: any) => {
      handleApiError(err, 'Đăng ký không thành công. Vui lòng kiểm tra lại thông tin.');
    },
  });

  const resendVerificationMutation = useMutation({
    mutationFn: () => authApi.resendVerification((email || usernameOrEmail).trim()),
    onSuccess: (data) => {
      toast.success(data.message || 'Mã OTP mới đã được gửi đến email của bạn.');
      setResendCooldown(60);
    },
    onError: (err: any) => {
      handleApiError(err, 'Không thể gửi lại mã OTP. Vui lòng thử lại sau.');
    },
  });

  const verifyMutation = useMutation({
    mutationFn: () => authApi.verifyEmail({ email: (email || usernameOrEmail).trim(), otp: otp.trim() }),
    onSuccess: () => {
      toast.success('Kích hoạt tài khoản thành công! Đang tự động đăng nhập...');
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
    onSuccess: (data) => {
      toast.success(data.message || 'Mã OTP đã được gửi đến email của bạn.');
      switchMode('reset');
      setResendCooldown(60);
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
    onSuccess: (data) => {
      toast.success(data.message || 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập.');
      switchMode('login');
    },
    onError: (err: any) => {
      handleApiError(err, 'Đặt lại mật khẩu thất bại. Vui lòng kiểm tra lại mã OTP.');
    },
  });

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (mode === 'login') {
      if (!usernameOrEmail.trim()) {
        errors.usernameOrEmail = 'Vui lòng nhập email hoặc tên đăng nhập';
      }
      if (!password) {
        errors.password = 'Vui lòng nhập mật khẩu';
      }
    } else if (mode === 'register') {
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
    } else if (mode === 'verify') {
      if (!otp.trim()) {
        errors.otp = 'Vui lòng nhập mã OTP';
      } else if (!/^\d{6}$/.test(otp.trim())) {
        errors.otp = 'Mã OTP phải gồm đúng 6 chữ số';
      }
    } else if (mode === 'forgot') {
      const targetEmail = (email || usernameOrEmail).trim();
      if (!targetEmail) {
        errors.email = 'Vui lòng nhập địa chỉ email';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
        errors.email = 'Email không đúng định dạng (ví dụ: name@example.com)';
      }
    } else if (mode === 'reset') {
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
    if (!validateForm()) return;

    if (mode === 'login') {
      loginMutation.mutate({ username: usernameOrEmail.trim(), password });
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

  const isFormComplete = (() => {
    if (mode === 'login') {
      return Boolean(usernameOrEmail.trim() && password);
    }
    if (mode === 'register') {
      return Boolean(fullName.trim() && username.trim() && email.trim() && password);
    }
    if (mode === 'verify') {
      return otp.trim().length === 6;
    }
    if (mode === 'forgot') {
      return Boolean((email || usernameOrEmail).trim());
    }
    if (mode === 'reset') {
      return otp.trim().length === 6 && Boolean(password);
    }
    return false;
  })();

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
    toast.info('Đã điền tài khoản Quản trị viên: admin / Admin@123456');
  };

  const fillQuickTestAccount = () => {
    setUsernameOrEmail('kiettest');
    setPassword('Password123!');
    setFieldErrors({});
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
      <form onSubmit={handleSubmit} noValidate className="p-4 space-y-3.5 text-xs">
        {mode === 'verify' && (
          <div className="space-y-3">
            <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900 flex items-start gap-2.5 text-blue-800 dark:text-blue-200">
              <MailCheck className="w-5 h-5 text-fb-primary shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-xs">Mã OTP đã được tạo cho email:</p>
                <p className="text-xs font-mono font-bold text-fb-primary">{email || usernameOrEmail}</p>
                <p className="text-caption text-slate-500 dark:text-slate-400">
                  (Kiểm tra hòm thư đến/spam hoặc log container <code>fb_mini_auth</code> nếu chạy local)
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
                    : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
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
                    : 'text-fb-primary hover:underline cursor-pointer'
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
                    : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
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
                  : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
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
                    : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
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
                    : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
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
                    : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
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
                    : 'text-fb-primary hover:underline cursor-pointer'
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
                      : 'border border-transparent focus:ring-1 focus:ring-fb-primary'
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

        {mode === 'login' && (
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={fillQuickAdminAccount}
              className="w-full py-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Dùng thử tài khoản Quản trị (admin)
            </button>
            <button
              type="button"
              onClick={fillQuickTestAccount}
              className="w-full py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-500" />
              Dùng thử nhanh tài khoản thành viên (kiettest)
            </button>
          </div>
        )}

        <div className="text-center pt-2 border-t border-divider-light/60 dark:border-divider-dark">
          {mode === 'login' ? (
            <p className="text-slate-600 dark:text-slate-400">
              Chưa có tài khoản?{' '}
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="text-fb-primary font-semibold hover:underline cursor-pointer"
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
                className="text-fb-primary font-semibold hover:underline cursor-pointer"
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
