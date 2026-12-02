import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Newspaper,
  Search,
  RefreshCw,
  KeyRound,
  Sun,
  Moon,
  LogOut,
} from 'lucide-react';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { authApi } from '@/features/auth/api/authApi';
import { useThemeStore } from '@/features/theme/useThemeStore';
import { toast } from 'sonner';

export const AdminNavbar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleLogout = async () => {
    const refreshToken = useAuthStore.getState().refreshToken;
    await authApi.logout(refreshToken);
    logout();
    navigate('/login');
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
      queryClient.invalidateQueries({ queryKey: ['posts'] }),
    ]);
    toast.success('Đã cập nhật dữ liệu mới nhất');
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const isDashboardActive = location.pathname === '/admin';
  const isFeedActive = location.pathname === '/';
  const isSearchActive = location.pathname === '/search';
  const isChangePasswordActive = location.pathname === '/change-password';

  return (
    <header className="sticky top-0 z-50 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 shadow-xs transition-colors">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        {/* Left: Navigation Icon-Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={() => navigate('/admin')}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
              isDashboardActive
                ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 font-bold border border-indigo-200/80 dark:border-indigo-800/80 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Bảng điều khiển Quản trị (/admin)"
            aria-label="Bảng điều khiển"
          >
            <LayoutDashboard className="w-4 h-4" />
          </button>

          <button
            onClick={() => navigate('/')}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
              isFeedActive
                ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 font-bold border border-indigo-200/80 dark:border-indigo-800/80 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Bảng tin cộng đồng (/)"
            aria-label="Bảng tin cộng đồng"
          >
            <Newspaper className="w-4 h-4" />
          </button>

          <button
            onClick={() => navigate('/search')}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
              isSearchActive
                ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 font-bold border border-indigo-200/80 dark:border-indigo-800/80 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Tìm kiếm (/search)"
            aria-label="Tìm kiếm"
          >
            <Search className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Actions Icon-Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="w-9 h-9 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-all cursor-pointer border border-transparent hover:border-slate-200 dark:hover:border-slate-700 active:scale-95 disabled:opacity-60"
            title="Làm mới dữ liệu"
            aria-label="Làm mới dữ liệu"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-indigo-600 dark:text-indigo-400' : ''}`}
            />
          </button>

          <button
            onClick={() => navigate('/change-password')}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer border active:scale-95 ${
              isChangePasswordActive
                ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 border-indigo-200/80 dark:border-indigo-800/80 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border-transparent hover:border-slate-200 dark:hover:border-slate-700'
            }`}
            title="Đổi mật khẩu"
            aria-label="Đổi mật khẩu"
          >
            <KeyRound className="w-4 h-4" />
          </button>

          <button
            onClick={toggleTheme}
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-all cursor-pointer border border-transparent hover:border-slate-200 dark:hover:border-slate-700 active:scale-95"
            title={theme === 'dark' ? 'Chuyển sang Giao diện Sáng' : 'Chuyển sang Giao diện Tối'}
            aria-label="Chuyển chế độ giao diện"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
          </button>

          <button
            onClick={handleLogout}
            className="w-9 h-9 rounded-xl bg-rose-50 hover:bg-rose-100/90 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 flex items-center justify-center transition-all cursor-pointer border border-rose-200/70 dark:border-rose-900/60 active:scale-95"
            title="Đăng xuất"
            aria-label="Đăng xuất"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
