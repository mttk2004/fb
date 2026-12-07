import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RegisterPage } from '../pages/RegisterPage';
import { VerifyPage } from '../pages/VerifyPage';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { ResetPasswordPage } from '../pages/ResetPasswordPage';
import { authApi } from '../api/authApi';

vi.mock('../api/authApi', () => ({
  authApi: {
    register: vi.fn(),
    verifyEmail: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
  },
}));

const renderWithProviders = (ui: React.ReactNode, initialEntries = ['/']) => {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
};

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('kiểm tra validate phía client khi username, email hoặc mật khẩu không hợp lệ', () => {
    renderWithProviders(<RegisterPage />);

    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A'), {
      target: { value: 'Nguyễn Văn A' },
    });
    fireEvent.change(screen.getByPlaceholderText('nguyen_a (tối thiểu 4 ký tự)'), {
      target: { value: 'ab' },
    });
    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'invalid-email' },
    });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), {
      target: { value: 'short' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));

    expect(screen.getByText('Tên đăng nhập phải có ít nhất 4 ký tự')).toBeInTheDocument();
    expect(screen.getByText(/Email không đúng định dạng/i)).toBeInTheDocument();
    expect(screen.getByText('Mật khẩu phải từ 8 đến 72 ký tự')).toBeInTheDocument();
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it('gửi đăng ký thành công và chuyển hướng sang /verify kèm email query', async () => {
    vi.mocked(authApi.register).mockResolvedValueOnce({ message: 'OK' } as never);

    renderWithProviders(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify" element={<VerifyPage />} />
      </Routes>,
      ['/register']
    );

    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A'), {
      target: { value: 'Minh Anh' },
    });
    fireEvent.change(screen.getByPlaceholderText('nguyen_a (tối thiểu 4 ký tự)'), {
      target: { value: 'minh_anh' },
    });
    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'minhanh@orbi.vn' },
    });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), {
      target: { value: 'OrbiPass123' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));

    await waitFor(() => {
      expect(authApi.register).toHaveBeenCalledWith({
        email: 'minhanh@orbi.vn',
        password: 'OrbiPass123',
        username: 'minh_anh',
        fullName: 'Minh Anh',
      });
    });

    expect(await screen.findByText('Kích hoạt tài khoản')).toBeInTheDocument();
    expect(screen.getByText('minhanh@orbi.vn')).toBeInTheDocument();
  });

  it('hiển thị lỗi từ server khi email hoặc username đã tồn tại', async () => {
    vi.mocked(authApi.register).mockRejectedValueOnce({
      response: {
        data: {
          errors: [{ field: 'username', reason: 'Tên người dùng đã được sử dụng' }],
        },
      },
    });

    renderWithProviders(<RegisterPage />);

    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A'), {
      target: { value: 'Minh Anh' },
    });
    fireEvent.change(screen.getByPlaceholderText('nguyen_a (tối thiểu 4 ký tự)'), {
      target: { value: 'minh_anh' },
    });
    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'minhanh@orbi.vn' },
    });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), {
      target: { value: 'OrbiPass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));

    expect(await screen.findByText('Tên người dùng đã được sử dụng')).toBeInTheDocument();
  });
});

describe('VerifyPage, ForgotPasswordPage & ResetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('VerifyPage xác thực mã OTP 6 chữ số thành công và hiển thị màn hình chúc mừng Orbi', async () => {
    vi.mocked(authApi.verifyEmail).mockResolvedValueOnce({ message: 'Verified' } as never);

    renderWithProviders(
      <Routes>
        <Route path="/verify" element={<VerifyPage />} />
      </Routes>,
      ['/verify?email=user%40orbi.vn']
    );

    fireEvent.change(screen.getByPlaceholderText('123456'), {
      target: { value: '654321' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác thực & Hoàn tất/i }));

    await waitFor(() => {
      expect(authApi.verifyEmail).toHaveBeenCalledWith({
        email: 'user@orbi.vn',
        otp: '654321',
      });
    });

    expect(await screen.findByText('Kích hoạt tài khoản thành công!')).toBeInTheDocument();
    expect(screen.getByText(/trải nghiệm Orbi ngay bây giờ/i)).toBeInTheDocument();
  });

  it('ForgotPasswordPage gửi yêu cầu OTP và cho phép chuyển sang trang đặt lại mật khẩu', async () => {
    vi.mocked(authApi.forgotPassword).mockResolvedValueOnce({ message: 'Sent' } as never);

    renderWithProviders(
      <Routes>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Routes>,
      ['/forgot-password']
    );

    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'recover@orbi.vn' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }));

    expect(await screen.findByText('Yêu cầu đã được tiếp nhận')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục đặt lại mật khẩu/i }));

    expect(await screen.findByText('Đặt lại mật khẩu mới')).toBeInTheDocument();
    expect(screen.getByText('recover@orbi.vn')).toBeInTheDocument();
  });

  it('ResetPasswordPage xác thực OTP + mật khẩu mới và báo thành công', async () => {
    vi.mocked(authApi.resetPassword).mockResolvedValueOnce({ message: 'Reset OK' } as never);

    renderWithProviders(
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Routes>,
      ['/reset-password?email=recover%40orbi.vn']
    );

    fireEvent.change(screen.getByPlaceholderText('Ví dụ: 123456'), {
      target: { value: '112233' },
    });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), {
      target: { value: 'NewSecret99' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại mật khẩu' }));

    await waitFor(() => {
      expect(authApi.resetPassword).toHaveBeenCalledWith({
        email: 'recover@orbi.vn',
        otp: '112233',
        newPassword: 'NewSecret99',
      });
    });

    expect(await screen.findByText('Đặt lại mật khẩu thành công!')).toBeInTheDocument();
  });
});
