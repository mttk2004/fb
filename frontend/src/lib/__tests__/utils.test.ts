import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cn, formatRelativeTime, formatFullDateTime } from '../utils';

describe('utils — cn, formatRelativeTime, formatFullDateTime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('cn gộp class và loại bỏ xung đột Tailwind', () => {
    expect(cn('px-2 py-1', 'px-4', false && 'hidden', 'text-sm')).toBe('py-1 px-4 text-sm');
  });

  it('formatRelativeTime trả về chuỗi rỗng khi thiếu hoặc sai định dạng ngày', () => {
    expect(formatRelativeTime()).toBe('');
    expect(formatRelativeTime('')).toBe('');
    expect(formatRelativeTime('not-a-valid-date')).toBe('');
  });

  it('formatRelativeTime trả về "Vừa xong" khi nhỏ hơn 60 giây hoặc trong tương lai', () => {
    expect(formatRelativeTime('2026-06-15T11:59:30.000Z')).toBe('Vừa xong');
    expect(formatRelativeTime('2026-06-15T12:05:00.000Z')).toBe('Vừa xong');
  });

  it('formatRelativeTime hiển thị đúng đơn vị phút, giờ, ngày, tuần, tháng, năm', () => {
    expect(formatRelativeTime('2026-06-15T11:45:00.000Z')).toBe('15 phút trước');
    expect(formatRelativeTime('2026-06-15T07:00:00.000Z')).toBe('5 giờ trước');
    expect(formatRelativeTime('2026-06-12T12:00:00.000Z')).toBe('3 ngày trước');
    expect(formatRelativeTime('2026-06-01T12:00:00.000Z')).toBe('2 tuần trước');
    expect(formatRelativeTime('2026-04-15T12:00:00.000Z')).toBe('2 tháng trước');
    expect(formatRelativeTime('2024-05-01T12:00:00.000Z')).toBe('2 năm trước');
  });

  it('formatFullDateTime trả về định dạng đầy đủ tiếng Việt để hiển thị khi hover', () => {
    expect(formatFullDateTime()).toBe('');
    expect(formatFullDateTime('invalid-date')).toBe('');

    const formatted = formatFullDateTime('2026-06-15T08:05:00');
    expect(formatted).toContain('Thứ Hai');
    expect(formatted).toContain('15 tháng 6, 2026');
    expect(formatted).toContain('lúc 08:05');
  });
});
