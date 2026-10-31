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
    <div className="bg-surface-light dark:bg-surface-dark border-b border-divider-light/40 dark:border-divider-dark px-4 py-2 text-xs">
      <div className="max-w-7xl mx-auto flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Server className="w-3.5 h-3.5 text-fb-primary" />
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Hạ tầng Gateway:
          </span>
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              gatewayConnected
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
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
            className="text-fb-primary hover:underline ml-1"
          >
            {showDetails ? 'Ẩn chi tiết' : 'Xem cấu hình'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={checkConnection}
            disabled={checking}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
            Kiểm tra kết nối
          </button>
        </div>
      </div>

      {showDetails && (
        <div className="max-w-7xl mx-auto mt-2 pt-2 border-t border-divider-light/40 dark:border-divider-dark text-slate-600 dark:text-slate-400 grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <span className="font-semibold text-slate-900 dark:text-slate-200">API Gateway:</span>{' '}
            <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">{API_BASE_URL}</code>
          </div>
          <div>
            <span className="font-semibold text-slate-900 dark:text-slate-200">STOMP WebSocket:</span>{' '}
            <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">{WS_BASE_URL}</code>
          </div>
          <div className="col-span-full text-slate-500 text-caption">
            *Khi triển khai Backend (Docker / Cloud), frontend sẽ tự động giao tiếp trực tiếp với các microservices qua Port 8080.
          </div>
        </div>
      )}
    </div>
  );
};
