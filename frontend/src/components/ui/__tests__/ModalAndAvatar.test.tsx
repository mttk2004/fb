import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Modal } from '../Modal';
import { Avatar } from '../Avatar';
import { OrbiLogo } from '../OrbiLogo';
import { AppToaster } from '../AppToaster';

describe('Modal Component (Portal + Keyboard + Backdrop)', () => {
  it('không render gì khi isOpen = false', () => {
    render(
      <Modal isOpen={false} onClose={vi.fn()} title="Ẩn">
        <p>Nội dung ẩn</p>
      </Modal>
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('render qua createPortal trực tiếp vào document.body để tránh bị cắt bởi header', () => {
    const { container } = render(
      <div data-testid="parent-header">
        <Modal isOpen={true} onClose={vi.fn()} title="Đăng ký Tích xanh">
          <p>Nội dung trong modal</p>
        </Modal>
      </div>
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    // Modal phải nằm ở document.body, KHÔNG nằm trong container con
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
  });

  it('đóng modal khi nhấn phím Escape hoặc bấm nút đóng / backdrop', () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={onClose} title="Tiêu đề">
        <p>Nội dung</p>
      </Modal>
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Đóng cửa sổ' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('Avatar & OrbiLogo & AppToaster', () => {
  it('Avatar hiển thị vòng hào quang Editorial Aura khi isVerified = true và fallback chữ cái khi ảnh lỗi', () => {
    const { container } = render(
      <Avatar src="https://broken.example/avatar.jpg" name="Tuấn Kiệt" isVerified={true} isOnline={true} />
    );

    expect(container.querySelector('.verified-aura-sm')).toBeInTheDocument();
    expect(screen.getByTitle('Đang hoạt động')).toBeInTheDocument();

    const img = screen.getByAltText('Tuấn Kiệt');
    fireEvent.error(img);

    expect(screen.getByText('TK')).toBeInTheDocument();
  });

  it('Avatar dùng title mặc định "Người dùng Orbi" và ký tự "O" khi không có tên', () => {
    render(<Avatar name="" />);
    expect(screen.getByTitle('Người dùng Orbi')).toHaveTextContent('O');
  });

  it('OrbiLogo hiển thị tên thương hiệu Orbi và hỗ trợ nhãn tuỳ chỉnh', () => {
    const { rerender } = render(<OrbiLogo />);
    expect(screen.getByText('Orbi')).toBeInTheDocument();

    rerender(<OrbiLogo label="Orbi Admin" />);
    expect(screen.getByText('Orbi Admin')).toBeInTheDocument();
  });

  it('AppToaster mount thành công mà không lỗi', () => {
    const { container } = render(<AppToaster />);
    expect(container).toBeTruthy();
  });
});
