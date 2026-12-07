import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PaymentResultPage } from '../pages/PaymentResultPage';
import { paymentApi } from '../api/paymentApi';
import { profileApi } from '@/features/profile/api/profileApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';

vi.mock('../api/paymentApi', () => ({
  paymentApi: {
    handleVNPayCallback: vi.fn(),
  },
}));

vi.mock('@/features/profile/api/profileApi', () => ({
  profileApi: {
    getMyProfile: vi.fn(),
  },
}));

describe('PaymentResultPage (VNPay Callback)', () => {
  const renderAt = (url: string) => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/payment/result" element={<PaymentResultPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      currentUser: {
        userId: 'u-1',
        username: 'kiet',
        fullName: 'Tuấn Kiệt',
        isVerified: false,
      },
    });
  });

  it('hiển thị thông báo thiếu tham số khi truy cập trực tiếp không có query VNPay', async () => {
    renderAt('/payment/result');

    expect(await screen.findByText('Giao dịch chưa hoàn tất')).toBeInTheDocument();
    expect(screen.getByText('Không tìm thấy thông tin tham số thanh toán.')).toBeInTheDocument();
    expect(paymentApi.handleVNPayCallback).not.toHaveBeenCalled();
  });

  it('xác thực thanh toán VNPay thành công, hiển thị biên lai và đồng bộ lại trạng thái isVerified', async () => {
    vi.mocked(paymentApi.handleVNPayCallback).mockResolvedValueOnce({
      success: true,
      orderCode: 998877,
      transactionNo: 'VNP123456',
      message: 'OK',
    });
    vi.mocked(profileApi.getMyProfile).mockResolvedValueOnce({
      userId: 'u-1',
      username: 'kiet',
      fullName: 'Tuấn Kiệt',
      isVerified: true,
    } as never);

    renderAt('/payment/result?vnp_ResponseCode=00&vnp_TxnRef=998877&vnp_TransactionNo=VNP123456&vnp_BankCode=NCB');

    expect(await screen.findByText('Đã kích hoạt Tích Xanh!')).toBeInTheDocument();
    expect(screen.getByText('998877')).toBeInTheDocument();
    expect(screen.getByText('VNP123456')).toBeInTheDocument();
    expect(screen.getByText('NCB')).toBeInTheDocument();

    await waitFor(() => {
      expect(useAuthStore.getState().currentUser?.isVerified).toBe(true);
    });
  });

  it('hiển thị màn hình lỗi khi VNPay callback báo thất bại hoặc API từ chối', async () => {
    vi.mocked(paymentApi.handleVNPayCallback).mockRejectedValueOnce({
      response: { data: { message: 'Chữ ký VNPay không hợp lệ' } },
    });

    renderAt('/payment/result?vnp_ResponseCode=24&vnp_TxnRef=998877');

    expect(await screen.findByText('Giao dịch chưa hoàn tất')).toBeInTheDocument();
    expect(screen.getByText('Chữ ký VNPay không hợp lệ')).toBeInTheDocument();
  });
});
