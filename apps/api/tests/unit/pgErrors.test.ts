import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { handleConstraintError } from '../../src/lib/pgErrors.js';

function handle(err: unknown) {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  const handled = handleConstraintError(err, res as unknown as Response);
  return { handled, res };
}

describe('handleConstraintError', () => {
  it('UT-09 maps Postgres constraint errors to HTTP responses', () => {
    const overlap = handle({ code: '23P01' });
    expect(overlap.handled).toBe(true);
    expect(overlap.res.status).toHaveBeenCalledWith(409);
    expect(overlap.res.json).toHaveBeenCalledWith({
      error: 'Room is already booked for these dates',
    });

    const foreignKey = handle({ code: '23503' });
    expect(foreignKey.handled).toBe(true);
    expect(foreignKey.res.status).toHaveBeenCalledWith(400);

    const check = handle({ code: '23514' });
    expect(check.handled).toBe(true);
    expect(check.res.status).toHaveBeenCalledWith(400);

    // Anything else is left for the generic error handler
    for (const other of [{ code: '42P01' }, new Error('boom'), null]) {
      const { handled, res } = handle(other);
      expect(handled).toBe(false);
      expect(res.status).not.toHaveBeenCalled();
    }
  });
});
