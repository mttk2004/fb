import { apiClient } from '@/lib/axios';

export interface CreatePaymentResponse {
  orderCode: number;
  paymentUrl: string;
  amount: number;
  packageType: string;
}

export interface PaymentCallbackResponse {
  success: boolean;
  orderCode: number;
  message: string;
  transactionNo?: string;
}

export const paymentApi = {
  createVNPayPayment: async (): Promise<CreatePaymentResponse> => {
    const response = await apiClient.post('/api/v1/payments/vnpay/create');
    return response.data?.data || response.data;
  },

  handleVNPayCallback: async (params: Record<string, string>): Promise<PaymentCallbackResponse> => {
    const response = await apiClient.get('/api/v1/payments/vnpay/callback', {
      params,
    });
    return response.data?.data || response.data;
  },

  mockSuccessPayment: async (): Promise<PaymentCallbackResponse> => {
    const response = await apiClient.post('/api/v1/payments/mock-success');
    return response.data?.data || response.data;
  },
};
