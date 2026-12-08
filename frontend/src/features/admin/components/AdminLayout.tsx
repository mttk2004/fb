import React from 'react';
import { AdminNavbar } from './AdminNavbar';
import { GatewayStatusBanner } from '@/components/feedback/GatewayStatusBanner';
import { AppToaster } from '@/components/ui/AppToaster';

interface AdminLayoutProps {
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  return (
    <div className="min-h-screen bg-main-light dark:bg-main-dark flex flex-col text-orbi-ink dark:text-[#F5F1EB] antialiased selection:bg-orbi-primary selection:text-white">
      <AppToaster />

      {/* Admin Specific Navbar */}
      <AdminNavbar />

      {/* Main Full-Width Content Container */}
      <main className="flex-1 w-full">
        {children}
      </main>

      {/* Gateway Connection Health Bar (Footer) */}
      <GatewayStatusBanner />
    </div>
  );
};
