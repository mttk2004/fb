import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  XCircle,
  BadgeCheck,
  ArrowRight,
  Home,
  User as UserIcon,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { paymentApi, PaymentCallbackResponse } from '@/features/payment/api/paymentApi';
import { profileApi } from '@/features/profile/api/profileApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';

export const PaymentResultPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currentUser } = useAuthStore();

  const [isLoading, setIsLoading] = useState(true);
  const [result, setResult] = useState<PaymentCallbackResponse | null>(null);

  useEffect(() => {
    const paramsObj: Record<string, string> = {};
    searchParams.forEach((value, key) => {
      paramsObj[key] = value;
    });

    if (Object.keys(paramsObj).length === 0) {
      setIsLoading(false);
      setResult({
        success: false,
        orderCode: 0,
        message: 'Không tìm thấy thông tin tham số thanh toán.',
      });
      return;
    }

    paymentApi
      .handleVNPayCallback(paramsObj)
      .then((res) => {
        setResult(res);
        if (res.success) {
          queryClient.invalidateQueries({ queryKey: ['users'] });
          queryClient.invalidateQueries({ queryKey: ['posts'] });
          queryClient.invalidateQueries({ queryKey: ['profile'] });

          profileApi
            .getMyProfile()
            .then((freshProfile) => {
              useAuthStore.getState().setCurrentUser(freshProfile);
            })
            .catch(() => {
              // Silently ignore if background fetch fails
            });
        }
      })
      .catch((err) => {
        setResult({
          success: false,
          orderCode: 0,
          message: err.response?.data?.message || 'Xác thực kết quả thanh toán từ VNPay thất bại.',
        });
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [searchParams, queryClient]);

  const orderCode = searchParams.get('vnp_TxnRef') || result?.orderCode;
  const transactionNo = searchParams.get('vnp_TransactionNo') || result?.transactionNo;
  const bankCode = searchParams.get('vnp_BankCode');

  return (
    <div className="max-w-xl mx-auto py-6 px-4">
      <div className="bg-surface-light dark:bg-surface-dark rounded-2xl shadow-card border border-divider-light/80 dark:border-divider-dark p-6 sm:p-8 animate-scale-in text-center">
        {isLoading ? (
          <div className="py-12 space-y-4">
            <div className="w-12 h-12 border-4 border-fb-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Đang xác thực giao dịch từ VNPay...
            </p>
          </div>
        ) : result?.success ? (
          <div className="space-y-6">
            <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto border-2 border-emerald-200 dark:border-emerald-800 animate-bounce">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/40 text-fb-primary text-xs font-semibold border border-blue-200 dark:border-blue-900/50">
                <BadgeCheck className="w-4 h-4 fill-fb-primary text-white" />
                <span>Meta Verified Trọn Đời</span>
              </div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                Thanh toán thành công!
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-sm mx-auto leading-relaxed">
                Chúc mừng bạn đã nâng cấp thành công. Huy hiệu dấu tích xanh chính chủ đã được gắn vào tài khoản của bạn.
              </p>
            </div>

            {/* Receipt Summary Card */}
            <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-4 border border-divider-light/80 dark:border-divider-dark text-xs space-y-2.5 text-left">
              <div className="flex justify-between items-center py-1 border-b border-divider-light/40 dark:border-divider-dark/40">
                <span className="text-slate-500">Gói dịch vụ</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">Meta Verified (Vĩnh viễn)</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-divider-light/40 dark:border-divider-dark/40">
                <span className="text-slate-500">Số tiền thanh toán</span>
                <span className="font-bold text-fb-primary">50.000 VNĐ</span>
              </div>
              {orderCode && (
                <div className="flex justify-between items-center py-1 border-b border-divider-light/40 dark:border-divider-dark/40">
                  <span className="text-slate-500">Mã đơn hàng</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">{orderCode}</span>
                </div>
              )}
              {transactionNo && (
                <div className="flex justify-between items-center py-1 border-b border-divider-light/40 dark:border-divider-dark/40">
                  <span className="text-slate-500">Mã giao dịch VNPay</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">{transactionNo}</span>
                </div>
              )}
              {bankCode && (
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-500">Ngân hàng</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{bankCode}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => navigate(currentUser?.username ? `/profile/${currentUser.username}` : '/profile')}
                leftIcon={<UserIcon className="w-4 h-4" />}
                className="w-full font-bold"
              >
                Xem trang cá nhân
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => navigate('/')}
                leftIcon={<Home className="w-4 h-4" />}
                className="w-full font-semibold"
              >
                Về bảng tin
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="w-16 h-16 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto border-2 border-rose-200 dark:border-rose-800">
              <XCircle className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                Giao dịch chưa hoàn tất
              </h1>
              <p className="text-xs text-rose-600 dark:text-rose-400 max-w-sm mx-auto leading-relaxed">
                {result?.message || 'Giao dịch thanh toán đã bị hủy hoặc xảy ra sự cố xác thực.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => navigate(-1)}
                leftIcon={<RotateCcw className="w-4 h-4" />}
                className="w-full font-semibold"
              >
                Thử lại
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => navigate('/')}
                leftIcon={<Home className="w-4 h-4" />}
                className="w-full font-semibold"
              >
                Về bảng tin
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
