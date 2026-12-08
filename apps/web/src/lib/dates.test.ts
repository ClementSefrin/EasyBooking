import { describe, expect, it } from 'vitest';
import {
  dayCount,
  formatDate,
  formatDays,
  formatRange,
  formatShort,
  fromIso,
  toIso,
} from '@/lib/dates';

describe('Date helpers', () => {
  it('UT-10 toIso and fromIso round-trip without timezone shift, and dayCount is inclusive', () => {
    for (const iso of ['2026-01-01', '2026-03-29', '2026-10-25', '2026-12-31', '2028-02-29']) {
      expect(toIso(fromIso(iso))).toBe(iso);
    }

    const d = fromIso('2026-12-08');
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 8]);
    expect(toIso(new Date(2026, 11, 8, 23, 59))).toBe('2026-12-08');

    expect(dayCount(fromIso('2026-12-10'), fromIso('2026-12-10'))).toBe(1);
    expect(dayCount(fromIso('2026-12-10'), fromIso('2026-12-12'))).toBe(3);
    // Across the daylight-saving change in October
    expect(dayCount(fromIso('2026-10-24'), fromIso('2026-10-26'))).toBe(3);
  });

  it('UT-13 dates are formatted in French', () => {
    const friday = new Date(2026, 11, 11);
    const sunday = new Date(2026, 11, 13);

    expect(formatDate(friday)).toBe('vendredi 11 décembre 2026');
    expect(formatShort(friday)).toMatch(/^11 déc\.? 2026$/);
    expect(formatRange(friday, friday)).toBe('vendredi 11 décembre 2026');
    expect(formatRange(friday, sunday)).toBe(
      'vendredi 11 décembre 2026 → dimanche 13 décembre 2026',
    );

    expect(formatDays(1)).toBe('1 day');
    expect(formatDays(3)).toBe('3 days');
  });
});
