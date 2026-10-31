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
  const [mode, setMode] = useState<'login' | 'register' | 'verify'>('login');
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [otp, setOtp] = useState('');

  const loginMutation = useMutation({
    mutationFn: (credentials: { username: string; password: string }) => authApi.login(credentials),
    onSuccess: (data) => {
      loginSuccess(data.tokens, data.profile);
      toast.success(`Chào mừng trở lại, ${data.profile.fullName || data.profile.username}!`);
      onClose();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.response?.data?.errors?.[0]?.reason || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.';
      toast.error(msg);
    },
  });

  const registerMutation = useMutation({
    mutationFn: () => authApi.register({ email, password, username, fullName }),
    onSuccess: (data) => {
      toast.success(data.message || 'Đăng ký thành công! Vui lòng nhập mã OTP.');
      setMode('verify');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.response?.data?.errors?.[0]?.reason || 'Đăng ký không thành công. Tên người dùng hoặc email có thể đã tồn tại.';
      toast.error(msg);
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
      const msg = err.response?.data?.message || 'Mã OTP không đúng hoặc đã hết hạn.';
      toast.error(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'login') {
      loginMutation.mutate({ username: usernameOrEmail, password });
    } else if (mode === 'register') {
      registerMutation.mutate();
    } else if (mode === 'verify') {
      verifyMutation.mutate();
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
          : 'Xác thực kích hoạt tài khoản'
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
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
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
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Ví dụ: 123456"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100 font-mono text-center text-lg tracking-widest font-bold"
              />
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
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ví dụ: Nguyễn Văn A"
                className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Tên người dùng (Username: chữ cái, số, gạch dưới, tối thiểu 4 ký tự)
              </label>
              <input
                type="text"
                required
                pattern="^[a-zA-Z0-9_]{4,50}$"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ví dụ: nguyen_a"
                className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100"
              />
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
              onChange={(e) => setUsernameOrEmail(e.target.value)}
              placeholder="kiettest hoặc name@example.com"
              className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100"
            />
          </div>
        )}

        {mode !== 'verify' && (
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Mật khẩu {mode === 'register' && '(Ít nhất 8 ký tự gồm chữ và số)'}
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={loginMutation.isPending || registerMutation.isPending || verifyMutation.isPending}
          className="w-full py-2.5 rounded-lg bg-fb-primary hover:bg-fb-primary-hover text-white font-bold text-sm shadow-sm transition-colors mt-2"
        >
          {loginMutation.isPending || registerMutation.isPending || verifyMutation.isPending
            ? 'Đang xử lý...'
            : mode === 'login'
            ? 'Đăng nhập'
            : mode === 'register'
            ? 'Tạo tài khoản'
            : 'Xác thực & Hoàn tất'}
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
                onClick={() => setMode('register')}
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
                onClick={() => setMode('login')}
                className="text-fb-primary font-semibold hover:underline"
              >
                Đăng nhập
              </button>
            </p>
          ) : (
            <button
              type="button"
              onClick={() => setMode('login')}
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
