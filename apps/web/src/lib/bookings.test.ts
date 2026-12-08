import { describe, expect, it } from 'vitest';
import { getStatus, SORTS, toItem, type Booking } from '@/lib/bookings';

const TODAY = '2026-12-08';

const booking = (
  id: number,
  start: string,
  end: string,
  created: string,
  capacity: number,
): Booking => ({
  id,
  room: id,
  room_name: `Room ${id}`,
  room_capacity: capacity,
  start_date: start,
  end_date: end,
  created_at: created,
});

// A: 3 days, B: 8 days, C: 3 days, D: 6 days
const A = booking(1, '2026-12-20', '2026-12-22', '2026-11-01T10:00:00Z', 2);
const B = booking(2, '2026-12-10', '2026-12-17', '2026-11-15T10:00:00Z', 6);
const C = booking(3, '2026-11-01', '2026-11-03', '2026-10-01T10:00:00Z', 4);
const D = booking(4, '2026-12-05', '2026-12-10', '2026-11-20T10:00:00Z', 4);

const order = (key: keyof typeof SORTS) =>
  [A, B, C, D]
    .map((b) => toItem(b, TODAY))
    .sort(SORTS[key].compare)
    .map((i) => i.id);

describe('Booking history', () => {
  it('UT-12 classifies bookings as upcoming, ongoing or past, and sorts the history', () => {
    // Status, including the edge cases around today
    expect(getStatus({ start_date: '2026-12-09', end_date: '2026-12-12' }, TODAY)).toBe('upcoming');
    expect(getStatus({ start_date: '2026-12-08', end_date: '2026-12-12' }, TODAY)).toBe('ongoing'); // starts today
    expect(getStatus({ start_date: '2026-12-01', end_date: '2026-12-08' }, TODAY)).toBe('ongoing'); // ends today
    expect(getStatus({ start_date: '2026-12-01', end_date: '2026-12-07' }, TODAY)).toBe('past');

    expect(toItem(A, TODAY).status).toBe('upcoming');
    expect(toItem(C, TODAY).status).toBe('past');
    expect(toItem(D, TODAY).status).toBe('ongoing');
    expect([A, B, C, D].map((b) => toItem(b, TODAY).days)).toEqual([3, 8, 3, 6]);

    // Sorts (ties fall back to most recently placed first)
    expect(order('placed-desc')).toEqual([4, 2, 1, 3]);
    expect(order('placed-asc')).toEqual([3, 1, 2, 4]);
    expect(order('start-asc')).toEqual([3, 4, 2, 1]);
    expect(order('start-desc')).toEqual([1, 2, 4, 3]);
    expect(order('length-desc')).toEqual([2, 4, 1, 3]);
    expect(order('length-asc')).toEqual([1, 3, 4, 2]);
    expect(order('capacity-asc')).toEqual([1, 4, 3, 2]);
    expect(order('capacity-desc')).toEqual([2, 4, 3, 1]);
  });
});
