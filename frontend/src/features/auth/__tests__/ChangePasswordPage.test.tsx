import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ChangePasswordPage } from '../pages/ChangePasswordPage';
import { useAuthStore } from '../stores/useAuthStore';
import { authApi } from '../api/authApi';

vi.mock('../api/authApi', () => ({
  authApi: {
    getSecurityInfo: vi.fn(),
    changePassword: vi.fn(),
  },
}));

describe('ChangePasswordPage', () => {
  const renderPage = () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/change-password']}>
          <Routes>
            <Route path="/change-password" element={<ChangePasswordPage />} />
            <Route path="/admin" element={<div>Admin Dashboard Route</div>} />
            <Route path="/" element={<div>User Home Route</div>} />
            <Route path="/login" element={<div>Login Route</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authApi.getSecurityInfo).mockResolvedValue({
      authProvider: 'LOCAL',
      hasPassword: true,
      email: 'kiet@orbi.vn',
    } as never);
    useAuthStore.setState({
      isAuthenticated: true,
      currentUser: {
        userId: 'u-1',
        username: 'kiet',
        fullName: 'Tuấn Kiệt',
        role: 'ROLE_USER',
      },
    });
  });

  it('hiển thị đầy đủ tab Danh sách chặn & Đổi mật khẩu cho người dùng thường', async () => {
    renderPage();

    expect(await screen.findByText('Quyền riêng tư & Bảo mật')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Danh sách chặn' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Hủy và quay về trang chủ' })).toBeInTheDocument();
  });

  it('ẩn tab Danh sách chặn cho ROLE_ADMIN và nút Hủy quay về /admin', async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      currentUser: {
        userId: 'admin-1',
        username: 'admin',
        fullName: 'System Admin',
        role: 'ROLE_ADMIN',
      },
    });

    renderPage();

    expect(await screen.findByText('Đổi mật khẩu Quản trị viên')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Danh sách chặn' })).not.toBeInTheDocument();

    const cancelBtn = await screen.findByRole('button', { name: 'Hủy và quay về bảng điều khiển' });
    fireEvent.click(cancelBtn);

    expect(await screen.findByText('Admin Dashboard Route')).toBeInTheDocument();
  });

  it('hiển thị giao diện thông báo Google OAuth thay vì form khi tài khoản đăng nhập bằng Google', async () => {
    vi.mocked(authApi.getSecurityInfo).mockResolvedValueOnce({
      authProvider: 'GOOGLE',
      hasPassword: false,
      email: 'google@orbi.vn',
    } as never);

    renderPage();

    expect(await screen.findByText('Tài khoản đăng nhập bằng Google')).toBeInTheDocument();
    expect(screen.getByText('Quản lý bảo mật trên Google')).toBeInTheDocument();
  });

  it('validate mật khẩu không khớp và xử lý mã lỗi 1103 từ backend', async () => {
    vi.mocked(authApi.changePassword).mockRejectedValueOnce({
      response: { data: { code: 1103 } },
    });

    renderPage();
    const inputs = await screen.findAllByPlaceholderText('••••••••');

    // Trường hợp mật khẩu xác nhận không khớp
    fireEvent.change(inputs[0], { target: { value: 'OldPass123' } });
    fireEvent.change(inputs[1], { target: { value: 'NewPass123' } });
    fireEvent.change(inputs[2], { target: { value: 'Mismatch123' } });

    const submitBtn = screen.getAllByRole('button', { name: 'Đổi mật khẩu' }).at(-1)!;
    fireEvent.click(submitBtn);

    expect(screen.getByText('Mật khẩu xác nhận không khớp với mật khẩu mới')).toBeInTheDocument();
    expect(authApi.changePassword).not.toHaveBeenCalled();

    // Sửa lại cho khớp -> gọi API trả mã 1103
    fireEvent.change(inputs[2], { target: { value: 'NewPass123' } });
    fireEvent.click(submitBtn);

    expect(await screen.findByText('Mật khẩu hiện tại không chính xác')).toBeInTheDocument();
  });

  it('đổi mật khẩu thành công hiển thị thông báo thành công và đếm ngược đăng nhập lại', async () => {
    vi.mocked(authApi.changePassword).mockResolvedValueOnce({ message: 'Changed' } as never);

    renderPage();
    const inputs = await screen.findAllByPlaceholderText('••••••••');

    fireEvent.change(inputs[0], { target: { value: 'OldPass123' } });
    fireEvent.change(inputs[1], { target: { value: 'NewPass456' } });
    fireEvent.change(inputs[2], { target: { value: 'NewPass456' } });

    const submitBtn = screen.getAllByRole('button', { name: 'Đổi mật khẩu' }).at(-1)!;
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(authApi.changePassword).toHaveBeenCalledWith({
        oldPassword: 'OldPass123',
        newPassword: 'NewPass456',
      });
    });

    expect(await screen.findByText('Đổi mật khẩu thành công!')).toBeInTheDocument();
  });
});
