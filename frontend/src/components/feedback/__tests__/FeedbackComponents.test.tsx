import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ErrorBoundary } from '../ErrorBoundary';
import { GatewayStatusBanner } from '../GatewayStatusBanner';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { apiClient } from '@/lib/axios';

vi.mock('@/lib/axios', () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

const BombComponent: React.FC<{ shouldThrow?: boolean }> = ({ shouldThrow }) => {
  if (shouldThrow) {
    throw new Error('Crash test UI');
  }
  return <div>Nội dung bình thường</div>;
};

describe('ErrorBoundary', () => {
  it('hiển thị children bình thường khi không có lỗi', () => {
    render(
      <ErrorBoundary>
        <BombComponent shouldThrow={false} />
      </ErrorBoundary>
    );
    expect(screen.getByText('Nội dung bình thường')).toBeInTheDocument();
  });

  it('bắt lỗi render và hiển thị màn hình khôi phục thân thiện', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <BombComponent shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Ôi! Có sự cố hiển thị')).toBeInTheDocument();
    expect(screen.getByText('Crash test UI')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tải lại trang/i })).toBeInTheDocument();
    consoleSpy.mockRestore();
  });
});

describe('GatewayStatusBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ gatewayConnected: true });
  });

  it('hiển thị trạng thái kết nối Gateway và bật/tắt chi tiết cấu hình', () => {
    render(<GatewayStatusBanner />);

    expect(screen.getByText(/Đã kết nối Spring Cloud Gateway/i)).toBeInTheDocument();
    expect(screen.queryByText(/STOMP WebSocket:/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xem cấu hình' }));
    expect(screen.getByText(/STOMP WebSocket:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ẩn chi tiết' }));
    expect(screen.queryByText(/STOMP WebSocket:/i)).not.toBeInTheDocument();
  });

  it('cập nhật trạng thái Sandbox khi kiểm tra kết nối gặp lỗi mạng', async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error('Network Error'));

    render(<GatewayStatusBanner />);
    fireEvent.click(screen.getByRole('button', { name: /Kiểm tra kết nối/i }));

    await waitFor(() => {
      expect(useAuthStore.getState().gatewayConnected).toBe(false);
    });
    expect(screen.getByText(/Chế độ Sandbox/i)).toBeInTheDocument();
  });

  it('đánh dấu đã kết nối khi Gateway phản hồi HTTP response (kể cả 401/404)', async () => {
    useAuthStore.setState({ gatewayConnected: false });
    vi.mocked(apiClient.get).mockRejectedValueOnce({ response: { status: 404 } });

    render(<GatewayStatusBanner />);
    fireEvent.click(screen.getByRole('button', { name: /Kiểm tra kết nối/i }));

    await waitFor(() => {
      expect(useAuthStore.getState().gatewayConnected).toBe(true);
    });
  });
});
