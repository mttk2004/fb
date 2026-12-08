import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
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
}) => {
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

  const handleVNPayCheckout = () => {
    setErrorMessage(null);
    createPaymentMutation.mutate();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="" maxWidth="md">
      <div className="p-5 sm:p-6 space-y-5">
        {/* Header Branding */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#3C6753] dark:text-[#6EC299] flex items-center justify-center mx-auto">
            <BadgeCheck className="w-8 h-8 fill-[#3C6753] dark:fill-[#6EC299] text-white dark:text-[#171412]" />
          </div>
          <h2 className="font-display text-xl font-bold text-orbi-ink dark:text-[#F5F1EB] flex items-center justify-center gap-1.5">
            Đăng ký Tích Xanh Verified
          </h2>
          <p className="text-xs text-orbi-muted dark:text-[#B5ABA1] max-w-sm mx-auto">
            Khẳng định uy tín cá nhân với huy hiệu xác minh chính chủ trên toàn bộ hệ thống Orbi.
          </p>
        </div>

        {/* Benefits list */}
        <div className="space-y-2.5 bg-orbi-oat dark:bg-orbi-oat-dark p-4 rounded-2xl border border-divider-light dark:border-divider-dark text-xs">
          <div className="flex items-start gap-2.5">
            <span className="p-1 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#3C6753] dark:text-[#6EC299] mt-0.5">
              <Check className="w-3 h-3" />
            </span>
            <span className="text-orbi-muted dark:text-[#B5ABA1]">
              <strong className="text-orbi-ink dark:text-[#F5F1EB]">Huy hiệu xác minh chính chủ:</strong> Xuất hiện bên cạnh tên bạn trên trang cá nhân, bảng tin, bình luận và tin nhắn.
            </span>
          </div>

          <div className="flex items-start gap-2.5">
            <span className="p-1 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#3C6753] dark:text-[#6EC299] mt-0.5">
              <Check className="w-3 h-3" />
            </span>
            <span className="text-orbi-muted dark:text-[#B5ABA1]">
              <strong className="text-orbi-ink dark:text-[#F5F1EB]">Chống mạo danh:</strong> Bảo vệ tài khoản và khẳng định quyền sở hữu thương hiệu cá nhân.
            </span>
          </div>

          <div className="flex items-start gap-2.5">
            <span className="p-1 rounded-full bg-[#D8EDE1] dark:bg-[#1F372B] text-[#3C6753] dark:text-[#6EC299] mt-0.5">
              <Check className="w-3 h-3" />
            </span>
            <span className="text-orbi-muted dark:text-[#B5ABA1]">
              <strong className="text-orbi-ink dark:text-[#F5F1EB]">Ưu tiên tìm kiếm &amp; tương tác:</strong> Hồ sơ nổi bật hơn trong kết quả tìm kiếm mọi người.
            </span>
          </div>
        </div>

        {/* Price Card: Lifetime 50.000 VND */}
        <div className="p-4 rounded-2xl border-2 border-orbi-primary bg-orbi-primary/[0.05] relative">
          <span className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full bg-orbi-primary text-white text-micro font-bold uppercase tracking-wider shadow-xs">
            Gói trọn đời
          </span>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-display font-bold text-sm text-orbi-ink dark:text-[#F5F1EB]">
                Verified Badge Trọn Đời
              </p>
              <p className="text-caption text-orbi-muted dark:text-[#9A9086]">
                Thanh toán 1 lần duy nhất • Sở hữu vĩnh viễn
              </p>
            </div>
            <div className="text-right">
              <span className="font-display text-xl font-extrabold text-orbi-primary">50.000</span>
              <span className="text-xs font-semibold text-orbi-muted ml-1">VNĐ</span>
            </div>
          </div>
        </div>

        {/* Test credentials info */}
        <div className="p-3.5 rounded-2xl bg-[#D6EFFA]/65 dark:bg-sky-950/40 border border-[#B0DDF0] dark:border-sky-800/60 text-[#003547] dark:text-sky-100 text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold">
            <Info className="w-4 h-4 flex-shrink-0" />
            <span>Thông tin thẻ ATM Test VNPay Sandbox:</span>
          </div>
          <div className="grid grid-cols-2 gap-1 text-caption opacity-90 pl-5 font-mono">
            <div>• Ngân hàng: <strong>NCB</strong></div>
            <div>• Số thẻ: <strong>9704198526191432198</strong></div>
            <div>• Chủ thẻ: <strong>NGUYEN VAN A</strong></div>
            <div>• Phát hành: <strong>07/15</strong></div>
            <div>• OTP SMS: <strong>123456</strong></div>
          </div>
        </div>

        {errorMessage && (
          <p className="text-xs text-[#93000A] dark:text-rose-300 font-medium text-center">{errorMessage}</p>
        )}

        {/* Actions */}
        <div className="pt-1">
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
            Thanh toán qua VNPay (50.000đ)
          </Button>
        </div>
      </div>
    </Modal>
  );
};
