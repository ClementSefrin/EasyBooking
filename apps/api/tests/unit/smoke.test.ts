import { describe, expect, it } from 'vitest';
import { todayIso } from '../../src/lib/schemas.js';

describe('SETUP: API unit environment', () => {
  it('SETUP-04 todayIso returns a YYYY-MM-DD date', () => {
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
