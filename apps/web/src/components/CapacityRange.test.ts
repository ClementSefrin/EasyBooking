import { describe, expect, it } from 'vitest';
import {
  describeCapacity,
  isCapacityFiltered,
  matchesCapacity,
  NO_CAPACITY_FILTER,
} from '@/components/CapacityRange';

describe('Capacity filter', () => {
  it('UT-11 filters by min and max (null = no limit) and labels each case', () => {
    expect(matchesCapacity(1, NO_CAPACITY_FILTER)).toBe(true);
    expect(matchesCapacity(99, NO_CAPACITY_FILTER)).toBe(true);

    const min4 = { min: 4, max: null };
    expect([3, 4, 6].map((c) => matchesCapacity(c, min4))).toEqual([false, true, true]);

    const max4 = { min: null, max: 4 };
    expect([4, 5].map((c) => matchesCapacity(c, max4))).toEqual([true, false]);

    const between = { min: 2, max: 4 };
    expect([1, 2, 3, 4, 5].map((c) => matchesCapacity(c, between))).toEqual([
      false,
      true,
      true,
      true,
      false,
    ]);

    expect(isCapacityFiltered(NO_CAPACITY_FILTER)).toBe(false);
    expect(isCapacityFiltered(min4)).toBe(true);
    expect(isCapacityFiltered(max4)).toBe(true);

    // Labels shown next to the slider
    expect(describeCapacity(NO_CAPACITY_FILTER)).toBe('Any');
    expect(describeCapacity({ min: 4, max: null })).toBe('4 or more');
    expect(describeCapacity({ min: null, max: 4 })).toBe('Up to 4');
    expect(describeCapacity({ min: 3, max: 3 })).toBe('3');
    expect(describeCapacity({ min: 2, max: 4 })).toBe('2 to 4');
  });
});
