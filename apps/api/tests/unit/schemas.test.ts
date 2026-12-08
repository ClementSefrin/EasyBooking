import { describe, expect, it } from 'vitest';
import { bookingCreateSchema, dateSchema, userCreateSchema } from '../../src/lib/schemas.js';
import { daysFromToday } from '../helpers/dates.js';

// Names of the fields that failed validation, e.g. ['start_date']
const failedFields = (r: { error?: { issues: { path: PropertyKey[] }[] } }) =>
  r.error?.issues.map((i) => i.path.join('.')) ?? [];

const booking = (start: string, end: string) => ({ room: 1, start_date: start, end_date: end });

describe('Date, booking and user schemas', () => {
  it('UT-01 dateSchema accepts real calendar dates', () => {
    for (const date of ['2026-12-08', '2028-02-29', '2026-01-01']) {
      expect(dateSchema.safeParse(date).success, date).toBe(true);
    }
  });

  it('UT-02 dateSchema rejects impossible dates and wrong formats', () => {
    const invalid = [
      '2026-02-31',
      '2026-13-01',
      '2027-02-29', // not a leap year
      '08/12/2026',
      '2026-1-5',
      '2026-12-08T10:00:00Z',
      '',
      'not-a-date',
    ];
    for (const date of invalid) {
      expect(dateSchema.safeParse(date).success, date).toBe(false);
    }
  });

  it('UT-03 booking cannot start in the past, but can start today', () => {
    const past = bookingCreateSchema.safeParse(booking(daysFromToday(-1), daysFromToday(0)));
    expect(past.success).toBe(false);
    expect(failedFields(past)).toContain('start_date');

    expect(bookingCreateSchema.safeParse(booking(daysFromToday(0), daysFromToday(0))).success).toBe(
      true,
    );
    expect(
      bookingCreateSchema.safeParse(booking(daysFromToday(10), daysFromToday(12))).success,
    ).toBe(true);
  });

  it('UT-04 booking end date cannot be before the start date', () => {
    const reversed = bookingCreateSchema.safeParse(booking(daysFromToday(5), daysFromToday(3)));
    expect(reversed.success).toBe(false);
    expect(failedFields(reversed)).toContain('end_date');

    expect(bookingCreateSchema.safeParse(booking(daysFromToday(5), daysFromToday(5))).success).toBe(
      true,
    );
  });

  it('UT-05 user schema enforces password length and cleans the email', () => {
    const base = { username: 'alice', email: 'alice@example.com' };
    const parse = (password: string) => userCreateSchema.safeParse({ ...base, password }).success;

    expect(parse('a'.repeat(7))).toBe(false);
    expect(parse('a'.repeat(8))).toBe(true);
    expect(parse('a'.repeat(72))).toBe(true);
    expect(parse('a'.repeat(73))).toBe(false);

    const cleaned = userCreateSchema.parse({
      username: '  alice  ',
      email: '  Alice@Example.COM ',
      password: 'password123',
    });
    expect(cleaned.username).toBe('alice');
    expect(cleaned.email).toBe('alice@example.com');

    expect(
      userCreateSchema.safeParse({ ...base, email: 'not-an-email', password: 'password123' })
        .success,
    ).toBe(false);
  });
});
