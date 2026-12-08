import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RichTextContent } from '../RichTextContent';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

describe('RichTextContent', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
  });

  it('biến #hashtag (kể cả tiếng Việt) thành nút điều hướng sang trang tìm kiếm bài viết', () => {
    render(<RichTextContent text="Đang học #SpringBoot và #LậpTrình nhé!" />);

    const springBtn = screen.getByRole('button', { name: '#SpringBoot' });
    fireEvent.click(springBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/search?q=%23SpringBoot&tab=posts');

    const vnBtn = screen.getByRole('button', { name: '#LậpTrình' });
    fireEvent.click(vnBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/search?q=%23L%E1%BA%ADpTr%C3%ACnh&tab=posts');
  });

  it('biến @username thành nút điều hướng sang trang cá nhân', () => {
    render(<RichTextContent text="Cảm ơn @johndoe đã hỗ trợ!" />);

    const mentionBtn = screen.getByRole('button', { name: '@johndoe' });
    fireEvent.click(mentionBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/profile/johndoe');
  });

  it('biến URL thành liên kết mở tab mới an toàn', () => {
    render(<RichTextContent text="Xem live demo tại https://orbi.tuankiet.uk ngay!" />);

    const link = screen.getByRole('link', { name: 'https://orbi.tuankiet.uk' });
    expect(link).toHaveAttribute('href', 'https://orbi.tuankiet.uk');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
