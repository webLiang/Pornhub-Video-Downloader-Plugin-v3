import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Toast from './Toast';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('toast dismiss timer', () => {
  it('hides two seconds after it appears even when the parent re-renders', () => {
    vi.useFakeTimers();
    const firstClose = vi.fn();
    const nextClose = vi.fn();
    const view = render(<Toast message="Task deleted" onClose={firstClose} />);

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    view.rerender(<Toast message="Task deleted" onClose={nextClose} />);
    expect(view.getByText('Task deleted')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(view.queryByText('Task deleted')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(firstClose).not.toHaveBeenCalled();
    expect(nextClose).toHaveBeenCalledTimes(1);
  });
});
