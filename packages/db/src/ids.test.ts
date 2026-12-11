import { describe, expect, it } from 'vitest';
import { toLocalDate } from './dates.js';
import { newId, setIdGenerator } from './ids.js';

describe('ids', () => {
  it('produces unique v4 UUIDs', () => {
    const ids = new Set(Array.from({ length: 500 }, newId));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('accepts an injected generator', () => {
    setIdGenerator(() => 'fixed');
    expect(newId()).toBe('fixed');
    setIdGenerator(() => crypto.randomUUID());
  });
});

describe('toLocalDate', () => {
  it('formats the device-local calendar date', () => {
    expect(toLocalDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(toLocalDate(new Date(2026, 11, 31, 0, 0).getTime())).toBe('2026-12-31');
  });
});
