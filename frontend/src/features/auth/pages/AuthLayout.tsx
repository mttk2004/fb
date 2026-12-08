import React from 'react';
import { Outlet, Navigate, Link, useLocation } from 'react-router-dom';
import { Sun, Moon, Sparkles, ShieldCheck, Zap, Layers } from 'lucide-react';
import { OrbiLogo } from '@/components/ui/OrbiLogo';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { useThemeStore } from '@/features/theme/useThemeStore';

export const AuthLayout: React.FC = () => {
  const { isAuthenticated } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const location = useLocation();

  // Nếu người dùng đã đăng nhập, tự động chuyển về trang chính hoặc trang redirect
  if (isAuthenticated) {
    const searchParams = new URLSearchParams(location.search);
    const redirectUrl = searchParams.get('redirect') || '/';
    return <Navigate to={redirectUrl} replace />;
  }

  const pathname = location.pathname;
  const showPrimaryTabs =
    pathname === '/' || pathname.startsWith('/login') || pathname.startsWith('/register');
  const activeAuthTab = pathname.startsWith('/register') ? 'register' : 'login';

  const authTabs = [
    { key: 'login', label: 'Đăng nhập', to: '/login' },
    { key: 'register', label: 'Đăng ký', to: '/register' },
  ] as const;

  return (
    <div className="min-h-screen bg-main-light dark:bg-main-dark flex flex-col lg:flex-row text-orbi-ink dark:text-[#F5F1EB] transition-colors">
      {/* Left Side: Warm Oat-Linen Editorial Showcase */}
      <aside className="w-full lg:w-1/2 bg-orbi-oat dark:bg-orbi-oat-dark border-b lg:border-b-0 lg:border-r border-divider-light dark:border-divider-dark px-6 sm:px-12 py-8 lg:py-12 flex flex-col justify-between gap-10">
        {/* Brand Top */}
        <div className="flex items-center justify-between">
          <OrbiLogo size="lg" />
          <button
            onClick={toggleTheme}
            aria-label="Chuyển chế độ sáng tối"
            className="lg:hidden w-9 h-9 rounded-full bg-surface-light dark:bg-surface-dark text-orbi-ink dark:text-[#F5F1EB] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover flex items-center justify-center border border-divider-light dark:border-divider-dark transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Hero Copy & Warm Feature Card */}
        <div className="max-w-lg space-y-6 my-auto">
          <h1 className="font-display font-bold text-3xl sm:text-[40px] leading-[1.14] tracking-[-0.02em] text-orbi-ink dark:text-[#F5F1EB]">
            Không gian gần gũi cho những ghi chú, kết nối và trò chuyện thật.
          </h1>

          <p className="text-sm sm:text-base text-orbi-muted dark:text-[#B5ABA1] leading-relaxed">
            Chia sẻ khoảnh khắc hằng ngày, kết nối vòng bạn bè thân thiết và nhắn tin thời gian thực — tinh gọn, rõ ràng, không nhiễu loạn.
          </p>

          {/* Editorial Warm Visual Showcase Frame */}
          <div className="hidden sm:grid grid-cols-2 gap-3 p-5 rounded-3xl bg-surface-light/70 dark:bg-surface-dark/60 border border-divider-light dark:border-divider-dark">
            <div className="p-3.5 rounded-2xl bg-main-light dark:bg-main-dark border border-divider-light/70 dark:border-divider-dark space-y-1.5">
              <div className="w-8 h-8 rounded-full bg-orbi-primary/12 text-orbi-primary flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </div>
              <p className="font-display font-semibold text-xs text-orbi-ink dark:text-[#F5F1EB]">Spring Boot 3</p>
              <p className="text-[11px] text-orbi-muted dark:text-[#9A9086]">Virtual Threads &amp; Gateway</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-main-light dark:bg-main-dark border border-divider-light/70 dark:border-divider-dark space-y-1.5">
              <div className="w-8 h-8 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#3C6753] dark:text-[#6EC299] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <p className="font-display font-semibold text-xs text-orbi-ink dark:text-[#F5F1EB]">Realtime Chat</p>
              <p className="text-[11px] text-orbi-muted dark:text-[#9A9086]">STOMP WebSocket 1-1</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-main-light dark:bg-main-dark border border-divider-light/70 dark:border-divider-dark space-y-1.5">
              <div className="w-8 h-8 rounded-full bg-[#D6EFFA] dark:bg-sky-950/60 text-[#003547] dark:text-sky-300 flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </div>
              <p className="font-display font-semibold text-xs text-orbi-ink dark:text-[#F5F1EB]">Event-Driven</p>
              <p className="text-[11px] text-orbi-muted dark:text-[#9A9086]">Kafka, Redis &amp; Outbox</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-main-light dark:bg-main-dark border border-divider-light/70 dark:border-divider-dark space-y-1.5">
              <div className="w-8 h-8 rounded-full bg-orbi-primary/12 text-orbi-primary flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <p className="font-display font-semibold text-xs text-orbi-ink dark:text-[#F5F1EB]">Bảo mật OTP</p>
              <p className="text-[11px] text-orbi-muted dark:text-[#9A9086]">Google OAuth2 &amp; SMTP</p>
            </div>
          </div>
        </div>

        {/* Bottom Editorial Note */}
        <p className="text-xs text-orbi-muted dark:text-[#9A9086]">
          Orbi Network · Bảo mật phiên đăng nhập &amp; xác thực OTP · © 2026
        </p>
      </aside>

      {/* Right Side: Centered Auth Card Container */}
      <main className="w-full lg:w-1/2 flex flex-col items-center justify-center px-5 sm:px-10 py-10 relative">
        {/* Desktop Top-Right Theme Toggle */}
        <button
          onClick={toggleTheme}
          aria-label="Chuyển chế độ sáng tối"
          className="hidden lg:flex absolute top-6 right-6 w-9 h-9 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover items-center justify-center border border-divider-light dark:border-divider-dark transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>

        <div className="w-full max-w-[448px] space-y-5">
          {/* Segmented Auth View Switcher (chỉ hiển thị Đăng nhập & Đăng ký) */}
          {showPrimaryTabs && (
            <div
              role="tablist"
              aria-label="Chế độ xác thực"
              className="grid grid-cols-2 gap-1 p-1 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark"
            >
              {authTabs.map((tab) => {
                const isActive = activeAuthTab === tab.key;
                return (
                  <Link
                    key={tab.key}
                    to={tab.to}
                    role="tab"
                    aria-selected={isActive}
                    className={`py-2 px-3 rounded-full text-xs font-semibold text-center transition-all truncate ${
                      isActive
                        ? 'bg-surface-light dark:bg-surface-dark text-orbi-primary shadow-xs border border-divider-light/60 dark:border-divider-dark'
                        : 'text-orbi-muted dark:text-[#B5ABA1] hover:text-orbi-ink dark:hover:text-[#F5F1EB] border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </div>
          )}

          {/* Auth Card */}
          <div className="w-full bg-surface-light dark:bg-surface-dark rounded-3xl shadow-card border border-divider-light dark:border-divider-dark p-7 sm:p-8 animate-scale-in">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
};
