import { describe, it, expect, vi } from 'vitest';
import {
  showToast,
  formatDate,
  getStatusText,
  getStatusClass,
  getWarningStatusText,
  getWarningStatusClass,
  getWarningDisplayText,
  downloadBlob,
  debounce,
} from '../src/utils';

describe('formatDate', () => {
  it('returns dash on empty input', () => {
    expect(formatDate('')).toBe('-');
  });

  it('formats ISO datetime with T separator', () => {
    expect(formatDate('2024-01-02T03:04:05.000Z')).toBe('2024-01-02 03:04:05');
  });

  it('returns at most 19 chars', () => {
    expect(formatDate('2024-01-02T03:04:05.123456').length).toBe(19);
  });
});

describe('getStatusText / getStatusClass', () => {
  it('maps known statuses', () => {
    expect(getStatusText('pending')).toBe('待整改');
    expect(getStatusText('rectifying')).toBe('整改中');
    expect(getStatusText('closed')).toBe('已关闭');
  });

  it('falls back to raw value on unknown status', () => {
    expect(getStatusText('unknown' as any)).toBe('unknown');
  });

  it('builds status class', () => {
    expect(getStatusClass('pending')).toBe('status-tag status-pending');
  });
});

describe('getWarningStatusText / getWarningStatusClass', () => {
  it('maps warning statuses', () => {
    expect(getWarningStatusText('normal')).toBe('正常');
    expect(getWarningStatusText('expiring_soon')).toBe('即将到期');
    expect(getWarningStatusText('overdue')).toBe('已超期');
    expect(getWarningStatusText('closed')).toBe('已结束');
  });

  it('returns dash when status is empty', () => {
    expect(getWarningStatusText(undefined)).toBe('-');
    expect(getWarningStatusText('')).toBe('-');
  });

  it('builds class with fallback', () => {
    expect(getWarningStatusClass('normal')).toBe('warning-tag warning-normal');
    expect(getWarningStatusClass(undefined)).toBe('warning-tag warning-normal');
  });
});

describe('getWarningDisplayText', () => {
  it('returns "未设置截止时间" when no deadline_date', () => {
    expect(getWarningDisplayText({ deadline_date: null })).toBe('未设置截止时间');
  });

  it('returns "已关闭" when status is closed', () => {
    expect(getWarningDisplayText({ deadline_date: '2099-01-01', status: 'closed' })).toBe('已关闭');
  });

  it('returns overdue text when is_overdue=true', () => {
    expect(
      getWarningDisplayText({
        deadline_date: '2020-01-01',
        status: 'pending',
        is_overdue: true,
        overdue_days: 5,
      })
    ).toBe('已超期 5 天');
  });

  it('returns remaining text when remaining_days is set', () => {
    expect(
      getWarningDisplayText({
        deadline_date: '2099-01-01',
        status: 'pending',
        is_overdue: false,
        remaining_days: 3,
      })
    ).toBe('剩余 3 天');
  });

  it('falls back to "-" otherwise', () => {
    expect(
      getWarningDisplayText({
        deadline_date: '2099-01-01',
        status: 'pending',
        is_overdue: false,
        remaining_days: null,
      })
    ).toBe('-');
  });
});

describe('debounce', () => {
  it('only fires once after the delay window', () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debounced = debounce(fn, 100);
    debounced();
    debounced();
    debounced('hello');
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(99);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('hello');
    vi.useRealTimers();
  });
});

describe('showToast', () => {
  it('appends a toast div to the body and removes it after 3s', () => {
    vi.useFakeTimers();
    showToast('hello');
    const toast = document.querySelector('.toast') as HTMLElement;
    expect(toast).not.toBeNull();
    expect(toast.textContent).toBe('hello');
    expect(toast.classList.contains('toast-success')).toBe(true);

    vi.advanceTimersByTime(3000);
    expect(document.querySelector('.toast')).toBeNull();
    vi.useRealTimers();
  });

  it('uses error class when type is error', () => {
    showToast('error msg', 'error');
    const toast = document.querySelector('.toast') as HTMLElement;
    expect(toast.classList.contains('toast-error')).toBe(true);
  });
});

describe('downloadBlob', () => {
  it('triggers an anchor click and revokes the object URL', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.fn();
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreate(tag) as any;
      if (tag === 'a') el.click = clickSpy;
      return el;
    });

    const blob = new Blob(['hello']);
    downloadBlob(blob, 'test.xlsx');

    expect(createSpy).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock');
  });
});
