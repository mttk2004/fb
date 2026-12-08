import React, { useState } from 'react';
import { Server, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { API_BASE_URL, WS_BASE_URL } from '@/config/env';
import { apiClient } from '@/lib/axios';

export const GatewayStatusBanner: React.FC = () => {
  const { gatewayConnected, setGatewayConnected } = useAuthStore();
  const [checking, setChecking] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const checkConnection = async () => {
    setChecking(true);
    try {
      await apiClient.get('/api/v1/auth/health', { timeout: 3000 });
      setGatewayConnected(true);
    } catch (err: unknown) {
      const axiosErr = err as { response?: unknown };
      if (axiosErr.response) {
        setGatewayConnected(true);
      } else {
        setGatewayConnected(false);
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <footer className="mt-auto bg-orbi-oat/80 dark:bg-orbi-oat-dark/90 border-t border-divider-light dark:border-divider-dark px-4 py-2.5 text-xs">
      <div className="max-w-[1360px] mx-auto flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Server className="w-3.5 h-3.5 text-orbi-primary" />
          <span className="font-medium text-orbi-muted dark:text-[#B5ABA1]">
            Hạ tầng Gateway:
          </span>
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              gatewayConnected
                ? 'text-[#3C6753] dark:text-[#6EC299]'
                : 'text-orbi-primary dark:text-[#E58A68]'
            }`}
          >
            {gatewayConnected ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Đã kết nối Spring Cloud Gateway
              </>
            ) : (
              <>
                <AlertCircle className="w-3.5 h-3.5" />
                Chế độ Sandbox (Gateway {API_BASE_URL} chưa kích hoạt)
              </>
            )}
          </span>
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="text-orbi-primary hover:underline ml-1 font-medium cursor-pointer"
          >
            {showDetails ? 'Ẩn chi tiết' : 'Xem cấu hình'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={checkConnection}
            disabled={checking}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark text-orbi-ink dark:text-[#F5F1EB] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
            Kiểm tra kết nối
          </button>
        </div>
      </div>

      {showDetails && (
        <div className="max-w-[1360px] mx-auto mt-2.5 pt-2.5 border-t border-divider-light dark:border-divider-dark text-orbi-muted dark:text-[#B5ABA1] grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <span className="font-semibold text-orbi-ink dark:text-[#F5F1EB]">API Gateway:</span>{' '}
            <code className="font-mono bg-surface-light dark:bg-surface-dark border border-divider-light/60 dark:border-divider-dark px-1.5 py-0.5 rounded-md">{API_BASE_URL}</code>
          </div>
          <div>
            <span className="font-semibold text-orbi-ink dark:text-[#F5F1EB]">STOMP WebSocket:</span>{' '}
            <code className="font-mono bg-surface-light dark:bg-surface-dark border border-divider-light/60 dark:border-divider-dark px-1.5 py-0.5 rounded-md">{WS_BASE_URL}</code>
          </div>
          <div className="col-span-full text-orbi-muted/80 dark:text-[#8E847A] text-caption">
            *Khi triển khai Backend (Docker / Cloud), frontend sẽ tự động giao tiếp trực tiếp với các microservices qua Port 8080.
          </div>
        </div>
      )}
    </footer>
  );
};
