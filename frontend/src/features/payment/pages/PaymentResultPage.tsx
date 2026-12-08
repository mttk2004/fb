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
    <div className="max-w-lg mx-auto py-8 px-4">
      <div className="bg-surface-light dark:bg-surface-dark rounded-3xl shadow-card border border-divider-light dark:border-divider-dark p-7 sm:p-9 animate-scale-in text-center">
        {isLoading ? (
          <div className="py-12 space-y-4">
            <div className="w-12 h-12 border-4 border-orbi-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-semibold text-orbi-ink dark:text-[#F5F1EB]">
              Đang xác thực giao dịch từ VNPay...
            </p>
          </div>
        ) : result?.success ? (
          <div className="space-y-6">
            <div className="w-16 h-16 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#1E4634] dark:text-[#6EC299] flex items-center justify-center mx-auto">
              <BadgeCheck className="w-9 h-9 fill-[#1E4634] dark:fill-[#6EC299] text-[#D8EDE1] dark:text-[#1F372B]" />
            </div>

            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-orbi-ink dark:text-[#F5F1EB]">
                Đã kích hoạt Tích Xanh!
              </h1>
              <p className="text-xs sm:text-sm text-orbi-muted dark:text-[#B5ABA1] max-w-sm mx-auto leading-relaxed">
                Thanh toán VNPay thành công và huy hiệu xác minh trọn đời của bạn đã được kích hoạt.
              </p>
            </div>

            {/* Warm Oat Receipt Summary Card (Orbi) */}
            <div className="bg-orbi-oat dark:bg-orbi-oat-dark rounded-2xl p-5 border border-divider-light dark:border-divider-dark text-xs space-y-2.5 text-left">
              <div className="flex justify-between items-center py-1">
                <span className="text-orbi-muted dark:text-[#9A9086]">Gói dịch vụ</span>
                <span className="font-semibold text-orbi-ink dark:text-[#F5F1EB]">Verified Badge (Trọn đời)</span>
              </div>
              <div className="flex justify-between items-center py-1 pb-2.5 border-b border-divider-light dark:border-divider-dark">
                <span className="text-orbi-muted dark:text-[#9A9086]">Số tiền thanh toán</span>
                <span className="font-display text-sm font-bold text-orbi-primary">50.000 VNĐ</span>
              </div>
              {orderCode && (
                <div className="flex justify-between items-center pt-1">
                  <span className="text-orbi-muted dark:text-[#9A9086]">Mã đơn hàng</span>
                  <span className="font-mono font-semibold text-orbi-ink dark:text-[#F5F1EB]">{orderCode}</span>
                </div>
              )}
              {transactionNo && (
                <div className="flex justify-between items-center">
                  <span className="text-orbi-muted dark:text-[#9A9086]">Mã giao dịch VNPay</span>
                  <span className="font-mono font-semibold text-orbi-ink dark:text-[#F5F1EB]">{transactionNo}</span>
                </div>
              )}
              {bankCode && (
                <div className="flex justify-between items-center">
                  <span className="text-orbi-muted dark:text-[#9A9086]">Ngân hàng</span>
                  <span className="font-mono font-semibold text-orbi-ink dark:text-[#F5F1EB]">{bankCode}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => navigate(currentUser?.username ? `/profile/${currentUser.username}` : '/profile')}
                leftIcon={<UserIcon className="w-4 h-4" />}
                className="w-full font-semibold"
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
            <div className="w-16 h-16 rounded-full bg-[#FFDAD6] dark:bg-rose-950/50 text-[#93000A] dark:text-rose-300 flex items-center justify-center mx-auto">
              <XCircle className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold text-orbi-ink dark:text-[#F5F1EB]">
                Giao dịch chưa hoàn tất
              </h1>
              <p className="text-xs text-[#93000A] dark:text-rose-300 max-w-sm mx-auto leading-relaxed">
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
