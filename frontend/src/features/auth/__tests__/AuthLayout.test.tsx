import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthLayout } from '../pages/AuthLayout';
import { useAuthStore } from '../stores/useAuthStore';

describe('AuthLayout Component', () => {
  const renderAtPath = (initialEntry: string) =>
    render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route element={<AuthLayout />}>
            <Route path="/" element={<div>Login View</div>} />
            <Route path="/login" element={<div>Login View</div>} />
            <Route path="/register" element={<div>Register View</div>} />
            <Route path="/verify" element={<div>Verify View</div>} />
            <Route path="/forgot-password" element={<div>Forgot View</div>} />
            <Route path="/reset-password" element={<div>Reset View</div>} />
          </Route>
          <Route path="/home-target" element={<div>Redirected Target</div>} />
        </Routes>
      </MemoryRouter>
    );

  beforeEach(() => {
    useAuthStore.setState({ isAuthenticated: false, currentUser: null });
  });

  it('chỉ hiển thị đúng 2 tab Đăng nhập và Đăng ký tại /login (không phơi bày Xác thực / Quên mật khẩu)', () => {
    renderAtPath('/login');

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).toHaveTextContent('Đăng nhập');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveTextContent('Đăng ký');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'false');
    expect(screen.queryByRole('tab', { name: /Xác thực|Quên mật khẩu|Khôi phục/i })).not.toBeInTheDocument();
    expect(screen.getByText('Orbi')).toBeInTheDocument();
  });

  it('kích hoạt tab Đăng ký khi truy cập /register', () => {
    renderAtPath('/register');

    const tabs = screen.getAllByRole('tab');
    expect(tabs[1]).toHaveTextContent('Đăng ký');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
  });

  it('ẩn hoàn toàn thanh tab trên /verify, /forgot-password và /reset-password', () => {
    for (const path of ['/verify', '/forgot-password', '/reset-password']) {
      const { unmount } = renderAtPath(path);
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('tự động điều hướng sang redirect param khi người dùng đã đăng nhập', () => {
    useAuthStore.setState({
      isAuthenticated: true,
      currentUser: { userId: 'u-1', username: 'orbi_user', fullName: 'Orbi User', role: 'ROLE_USER' },
    });

    renderAtPath('/login?redirect=%2Fhome-target');
    expect(screen.getByText('Redirected Target')).toBeInTheDocument();
  });
});
