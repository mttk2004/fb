import React from 'react';
import { AdminNavbar } from './AdminNavbar';
import { GatewayStatusBanner } from '@/components/feedback/GatewayStatusBanner';
import { Toaster } from 'sonner';

interface AdminLayoutProps {
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col text-slate-900 dark:text-slate-100 antialiased selection:bg-indigo-500 selection:text-white">
      <Toaster position="bottom-left" richColors />

      {/* Gateway Connection Health Bar */}
      <GatewayStatusBanner />

      {/* Admin Specific Navbar */}
      <AdminNavbar />

      {/* Main Full-Width Content Container */}
      <main className="flex-1 w-full">
        {children}
      </main>
    </div>
  );
};
