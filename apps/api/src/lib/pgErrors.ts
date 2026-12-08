import type { Response } from 'express';

const FK_VIOLATION = '23503';
const CHECK_VIOLATION = '23514';
const EXCLUSION_VIOLATION = '23P01';

// Maps database constraint errors to HTTP responses. Returns true if handled.
export function handleConstraintError(err: unknown, res: Response): boolean {
  switch ((err as { code?: string })?.code) {
    case EXCLUSION_VIOLATION:
      res.status(409).json({ error: 'Room is already booked for these dates' });
      return true;
    case FK_VIOLATION:
      res.status(400).json({ error: 'Room or user does not exist' });
      return true;
    case CHECK_VIOLATION:
      res.status(400).json({ error: 'end_date must be on or after start_date' });
      return true;
    default:
      return false;
  }
}
