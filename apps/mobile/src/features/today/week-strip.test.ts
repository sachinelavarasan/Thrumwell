import { describe, expect, it } from '@jest/globals';

import { stripDates } from './week-strip';

describe('stripDates', () => {
  it('ends today for any of the last seven days', () => {
    for (const d of ['2026-12-29', '2026-12-23']) {
      const s = stripDates(d, '2026-12-29');
      expect([s[0], s[6], s.length]).toEqual(['2026-12-23', '2026-12-29', 7]);
    }
  });

  it('moves back a week at a time and always holds the selected day', () => {
    expect(stripDates('2026-12-22', '2026-12-29')).toEqual([
      '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22',
    ]);
    expect(stripDates('2026-10-05', '2026-12-29')).toContain('2026-10-05');
  });
});
