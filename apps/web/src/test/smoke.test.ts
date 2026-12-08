import { describe, expect, it } from 'vitest';
import { toIso } from '@/lib/dates';

describe('SETUP: web test environment', () => {
  it('SETUP-03 runs in jsdom with the @ alias and jest-dom matchers', () => {
    expect(document.body).toBeInTheDocument();
    expect(toIso(new Date(2026, 11, 8))).toBe('2026-12-08');
  });
});
