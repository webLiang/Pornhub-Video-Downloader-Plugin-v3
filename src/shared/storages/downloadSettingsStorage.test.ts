import { describe, expect, test, vi } from 'vitest';

vi.hoisted(() => {
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: vi.fn(async () => ({})),
        set: vi.fn(async () => undefined),
        onChanged: { addListener: vi.fn() },
      },
    },
  });
});

import { getMaxActiveTasks } from './downloadSettingsStorage';

describe('getMaxActiveTasks', () => {
  test('keeps the previous limit of 6 when the setting is missing or invalid', () => {
    expect(getMaxActiveTasks(undefined)).toBe(6);
    expect(getMaxActiveTasks({})).toBe(6);
    expect(getMaxActiveTasks({ maxActiveTasks: Number.NaN })).toBe(6);
  });

  test('clamps a saved value to the 1–6 queue range', () => {
    expect(getMaxActiveTasks({ maxActiveTasks: 1 })).toBe(1);
    expect(getMaxActiveTasks({ maxActiveTasks: 6 })).toBe(6);
    expect(getMaxActiveTasks({ maxActiveTasks: 0 })).toBe(1);
    expect(getMaxActiveTasks({ maxActiveTasks: 9 })).toBe(6);
    expect(getMaxActiveTasks({ maxActiveTasks: 1.6 })).toBe(2);
  });
});
