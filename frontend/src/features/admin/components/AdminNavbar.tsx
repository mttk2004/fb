import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Eye,
  Search,
  RefreshCw,
  KeyRound,
  Sun,
  Moon,
  LogOut,
} from 'lucide-react';
import { OrbiLogo } from '@/components/ui/OrbiLogo';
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
    <header className="sticky top-0 z-50 h-14 bg-surface-light dark:bg-surface-dark border-b border-divider-light dark:border-divider-dark transition-colors">
      <div className="max-w-[1360px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
        {/* Left: Orbi Admin Brand + ROLE_ADMIN pill */}
        <div
          onClick={() => navigate('/admin')}
          className="flex items-center gap-2.5 cursor-pointer group shrink-0"
        >
          <OrbiLogo size="sm" label="Orbi Admin" />
          <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#1E4634] dark:text-[#A9D7BE] font-mono text-[10px] font-semibold tracking-wide">
            ROLE_ADMIN
          </span>
        </div>

        {/* Center: Pill Segmented Admin Navigation */}
        <nav className="flex items-center gap-1 p-1 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark">
          <button
            onClick={() => navigate('/admin')}
            className={`px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              isDashboardActive
                ? 'bg-surface-light dark:bg-surface-dark text-orbi-primary border border-divider-light/70 dark:border-divider-dark shadow-xs'
                : 'text-orbi-muted dark:text-[#B5ABA1] hover:text-orbi-ink dark:hover:text-[#F5F1EB] border border-transparent'
            }`}
            title="Bảng điều khiển Quản trị (/admin)"
            aria-label="Bảng điều khiển"
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Bảng điều khiển</span>
          </button>

          <button
            onClick={() => navigate('/')}
            className={`px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              isFeedActive
                ? 'bg-surface-light dark:bg-surface-dark text-orbi-primary border border-divider-light/70 dark:border-divider-dark shadow-xs'
                : 'text-orbi-muted dark:text-[#B5ABA1] hover:text-orbi-ink dark:hover:text-[#F5F1EB] border border-transparent'
            }`}
            title="Giám sát bảng tin (/)"
            aria-label="Bảng tin cộng đồng"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Giám sát tin</span>
          </button>

          <button
            onClick={() => navigate('/search')}
            className={`px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              isSearchActive
                ? 'bg-surface-light dark:bg-surface-dark text-orbi-primary border border-divider-light/70 dark:border-divider-dark shadow-xs'
                : 'text-orbi-muted dark:text-[#B5ABA1] hover:text-orbi-ink dark:hover:text-[#F5F1EB] border border-transparent'
            }`}
            title="Tìm kiếm (/search)"
            aria-label="Tìm kiếm"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Tìm kiếm</span>
          </button>
        </nav>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="w-9 h-9 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#F5F1EB] flex items-center justify-center transition-all cursor-pointer disabled:opacity-60"
            title="Làm mới dữ liệu"
            aria-label="Làm mới dữ liệu"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-orbi-primary' : ''}`}
            />
          </button>

          <button
            onClick={() => navigate('/change-password')}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              isChangePasswordActive
                ? 'bg-orbi-primary text-white'
                : 'bg-orbi-oat dark:bg-orbi-oat-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#F5F1EB]'
            }`}
            title="Đổi mật khẩu"
            aria-label="Đổi mật khẩu"
          >
            <KeyRound className="w-4 h-4" />
          </button>

          <button
            onClick={toggleTheme}
            className="w-9 h-9 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#F5F1EB] flex items-center justify-center transition-all cursor-pointer"
            title={theme === 'dark' ? 'Chuyển sang Giao diện Sáng' : 'Chuyển sang Giao diện Tối'}
            aria-label="Chuyển chế độ giao diện"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            onClick={handleLogout}
            className="px-3.5 h-9 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark hover:bg-[#FFDAD6] hover:text-[#93000A] hover:border-[#F5B7B1] dark:hover:bg-rose-950/50 dark:hover:text-rose-300 text-orbi-ink dark:text-[#F5F1EB] text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
            title="Đăng xuất"
            aria-label="Đăng xuất"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      </div>
    </header>
  );
};
