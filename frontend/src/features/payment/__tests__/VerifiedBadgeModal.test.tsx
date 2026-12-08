import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { VerifiedBadgeModal } from '../components/VerifiedBadgeModal';
import { paymentApi } from '../api/paymentApi';

vi.mock('sonner', () => ({
  toast: {
    info: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../api/paymentApi', () => ({
  paymentApi: {
    createVNPayPayment: vi.fn(),
  },
}));

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

describe('VerifiedBadgeModal Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hiển thị thông tin gói Tích Xanh Verified trọn đời 50.000 VNĐ và thẻ test VNPay', () => {
    render(
      <QueryClientProvider client={createQueryClient()}>
        <VerifiedBadgeModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    expect(screen.getByText('Đăng ký Tích Xanh Verified')).toBeInTheDocument();
    expect(screen.getByText('Verified Badge Trọn Đời')).toBeInTheDocument();
    expect(screen.getByText('50.000')).toBeInTheDocument();
    expect(screen.getByText('9704198526191432198')).toBeInTheDocument();
  });

  it('gọi API createVNPayPayment khi bấm nút thanh toán và hiển thị lỗi nếu thất bại', async () => {
    vi.mocked(paymentApi.createVNPayPayment).mockRejectedValueOnce({
      response: { data: { message: 'Cổng VNPay đang bảo trì' } },
    });

    render(
      <QueryClientProvider client={createQueryClient()}>
        <VerifiedBadgeModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Thanh toán qua VNPay/i }));

    await waitFor(() => expect(paymentApi.createVNPayPayment).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Cổng VNPay đang bảo trì')).toBeInTheDocument();
  });
});
