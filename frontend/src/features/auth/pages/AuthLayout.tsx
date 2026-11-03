import React from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { Sun, Moon, Sparkles, ShieldCheck, Zap, Layers } from 'lucide-react';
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

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col justify-between text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top right theme toggle */}
      <div className="w-full max-w-6xl mx-auto px-4 pt-4 sm:pt-6 flex justify-end">
        <button
          onClick={toggleTheme}
          aria-label="Chuyển chế độ sáng tối"
          className="w-9 h-9 rounded-full bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center shadow-xs border border-divider-light dark:border-divider-dark transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Main split container */}
      <div className="w-full max-w-6xl mx-auto px-4 py-8 sm:py-12 flex-1 flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-8 lg:gap-16">
        {/* Left Side: Brand & Hero Description */}
        <div className="w-full lg:w-1/2 text-center lg:text-left space-y-4 max-w-lg lg:max-w-none">
          <div className="inline-flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-fb-primary text-white flex items-center justify-center font-black text-[38px] leading-none pt-1 pr-0.5 shadow-md">
              f
            </div>
            <h1 className="font-bold text-3xl sm:text-4xl tracking-tight text-fb-primary">
              facebook<span className="text-slate-700 dark:text-slate-200 text-xl sm:text-2xl font-semibold ml-1.5">mini</span>
            </h1>
          </div>

          <p className="text-base sm:text-xl text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
            Facebook Mini giúp bạn kết nối, chia sẻ khoảnh khắc và trò chuyện trong thời gian thực với bạn bè.
          </p>

          <div className="hidden sm:flex flex-wrap gap-2 pt-2 justify-center lg:justify-start">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-caption font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40">
              <Zap className="w-3.5 h-3.5 text-fb-primary" /> Spring Boot 3 & Virtual Threads
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-caption font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" /> Realtime WebSocket Chat
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-caption font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/40">
              <Layers className="w-3.5 h-3.5 text-purple-500" /> Event-Driven (Kafka & Outbox)
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-caption font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-500" /> SMTP Real Email & OTP
            </span>
          </div>
        </div>

        {/* Right Side: Auth Card */}
        <div className="w-full lg:w-1/2 flex justify-center lg:justify-end">
          <div className="w-full max-w-md bg-surface-light dark:bg-surface-dark rounded-2xl shadow-card border border-divider-light/80 dark:border-divider-dark p-6 sm:p-8 animate-scale-in">
            <Outlet />
          </div>
        </div>
      </div>

      {/* Bottom Footer */}
      <footer className="w-full max-w-6xl mx-auto px-4 py-6 text-center text-caption text-slate-500 dark:text-slate-400 border-t border-divider-light/60 dark:border-divider-dark">
        <div className="flex flex-wrap items-center justify-center gap-4 mb-2">
          <span>Tiếng Việt</span>
          <span>English (US)</span>
          <span>Français (France)</span>
          <span>日本語</span>
        </div>
        <p>Facebook Mini © 2026 • Kiến trúc Microservices phân tán với Spring Boot 3, Kafka, Redis, PostgreSQL & MinIO.</p>
      </footer>
    </div>
  );
};
