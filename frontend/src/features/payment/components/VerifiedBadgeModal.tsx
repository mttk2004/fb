import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  ShieldCheck,
  Zap,
  Sparkles,
  Check,
  CreditCard,
  ExternalLink,
  Info,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { paymentApi } from '@/features/payment/api/paymentApi';
import { toast } from 'sonner';

interface VerifiedBadgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const VerifiedBadgeModal: React.FC<VerifiedBadgeModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const createPaymentMutation = useMutation({
    mutationFn: () => paymentApi.createVNPayPayment(),
    onSuccess: (data) => {
      if (data.paymentUrl) {
        toast.info('Đang chuyển hướng sang cổng thanh toán VNPay Sandbox...');
        window.location.href = data.paymentUrl;
      }
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || 'Không thể tạo phiên thanh toán VNPay. Vui lòng thử lại sau.';
      setErrorMessage(msg);
      toast.error(msg);
    },
  });

  const mockPaymentMutation = useMutation({
    mutationFn: () => paymentApi.mockSuccessPayment(),
    onSuccess: () => {
      toast.success('Chúc mừng! Bạn đã sở hữu huy hiệu tích xanh Meta Verified vĩnh viễn.');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      onClose();
      if (onSuccess) onSuccess();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || 'Kích hoạt thử nghiệm thất bại.';
      setErrorMessage(msg);
      toast.error(msg);
    },
  });

  const handleVNPayCheckout = () => {
    setErrorMessage(null);
    createPaymentMutation.mutate();
  };

  const handleMockCheckout = () => {
    setErrorMessage(null);
    mockPaymentMutation.mutate();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="" maxWidth="md">
      <div className="p-5 sm:p-6 space-y-5">
        {/* Header Branding */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-fb-primary flex items-center justify-center mx-auto border border-blue-200 dark:border-blue-900/60 shadow-xs">
            <BadgeCheck className="w-8 h-8 fill-fb-primary text-white" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center justify-center gap-1.5">
            Đăng ký Meta Verified
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Khẳng định uy tín cá nhân với huy hiệu dấu tích xanh chính chủ trên toàn bộ hệ thống Facebook Mini.
          </p>
        </div>

        {/* Benefits list */}
        <div className="space-y-2.5 bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-divider-light/80 dark:border-divider-dark text-xs">
          <div className="flex items-start gap-2.5">
            <span className="p-1 rounded-full bg-blue-100 dark:bg-blue-950 text-fb-primary mt-0.5">
              <Check className="w-3.5 h-3.5" />
            </span>
            <span className="text-slate-700 dark:text-slate-300">
              <strong className="text-slate-900 dark:text-slate-100">Dấu tích xanh chính chủ:</strong> Xuất hiện bên cạnh tên bạn trên trang cá nhân, bảng tin, bình luận và thanh tìm kiếm.
            </span>
          </div>

          <div className="flex items-start gap-2.5">
            <span className="p-1 rounded-full bg-blue-100 dark:bg-blue-950 text-fb-primary mt-0.5">
              <Check className="w-3.5 h-3.5" />
            </span>
            <span className="text-slate-700 dark:text-slate-300">
              <strong className="text-slate-900 dark:text-slate-100">Chống mạo danh:</strong> Bảo vệ tài khoản và khẳng định quyền sở hữu thương hiệu cá nhân.
            </span>
          </div>

          <div className="flex items-start gap-2.5">
            <span className="p-1 rounded-full bg-blue-100 dark:bg-blue-950 text-fb-primary mt-0.5">
              <Check className="w-3.5 h-3.5" />
            </span>
            <span className="text-slate-700 dark:text-slate-300">
              <strong className="text-slate-900 dark:text-slate-100">Ưu tiên tương tác:</strong> Bài viết và bình luận của bạn nổi bật hơn trong cộng đồng bạn bè.
            </span>
          </div>
        </div>

        {/* Price Card: Lifetime 50.000 VND */}
        <div className="p-4 rounded-xl border-2 border-fb-primary bg-blue-50/40 dark:bg-blue-950/20 relative">
          <span className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full bg-fb-primary text-white text-micro font-bold uppercase tracking-wider shadow-xs">
            Gói trọn đời
          </span>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-bold text-sm text-slate-900 dark:text-slate-100">
                Meta Verified Trọn Đời
              </p>
              <p className="text-caption text-slate-500">
                Thanh toán 1 lần duy nhất • Sở hữu vĩnh viễn
              </p>
            </div>
            <div className="text-right">
              <span className="text-xl font-extrabold text-fb-primary">50.000</span>
              <span className="text-xs font-semibold text-slate-500 ml-1">VNĐ</span>
            </div>
          </div>
        </div>

        {/* Test credentials info for teacher / testing */}
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-amber-900 dark:text-amber-200 text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
            <Info className="w-4 h-4 flex-shrink-0" />
            <span>Thông tin thẻ ATM Test VNPay Sandbox (Dành cho kiểm thử/chấm đồ án):</span>
          </div>
          <div className="grid grid-cols-2 gap-1 text-caption text-slate-600 dark:text-slate-300 pl-5">
            <div>• Ngân hàng: <strong className="text-slate-800 dark:text-slate-100">NCB</strong></div>
            <div>• Số thẻ: <strong className="text-slate-800 dark:text-slate-100">9704198526191432198</strong></div>
            <div>• Tên chủ thẻ: <strong className="text-slate-800 dark:text-slate-100">NGUYEN VAN A</strong></div>
            <div>• Ngày phát hành: <strong className="text-slate-800 dark:text-slate-100">07/15</strong></div>
            <div>• OTP SMS: <strong className="text-slate-800 dark:text-slate-100">123456</strong></div>
          </div>
        </div>

        {errorMessage && (
          <p className="text-xs text-rose-500 font-medium text-center">{errorMessage}</p>
        )}

        {/* Actions */}
        <div className="space-y-2 pt-1">
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={handleVNPayCheckout}
            isLoading={createPaymentMutation.isPending}
            loadingText="Đang kết nối cổng VNPay..."
            leftIcon={<CreditCard className="w-4 h-4" />}
            rightIcon={<ExternalLink className="w-3.5 h-3.5 opacity-80" />}
            className="w-full font-bold shadow-sm"
          >
            Thanh toán qua VNPay Sandbox (50.000đ)
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={handleMockCheckout}
            isLoading={mockPaymentMutation.isPending}
            loadingText="Đang kích hoạt thử nghiệm..."
            leftIcon={<Sparkles className="w-4 h-4 text-amber-500" />}
            className="w-full text-xs font-semibold"
          >
            Kích hoạt thử nghiệm nhanh (Mock 1-Click)
          </Button>
        </div>
      </div>
    </Modal>
  );
};
