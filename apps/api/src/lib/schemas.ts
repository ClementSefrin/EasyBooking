import { z } from 'zod';

const HOTEL_TZ = 'Europe/Paris';

// Today's date at the hotel as 'YYYY-MM-DD' (the en-CA locale formats dates this way)
export const todayIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: HOTEL_TZ }).format(new Date());

// 'YYYY-MM-DD' that is also a real calendar date (rejects 2026-02-31 and 2026-13-01)
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected format YYYY-MM-DD')
  .refine(
    (s) => {
      const d = new Date(`${s}T00:00:00Z`);
      // Invalid dates (month 13, day 00...) must return false, not throw
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
    },
    { message: 'Invalid date' },
  );

// ---- users ----
export const userCreateSchema = z.object({
  username: z.string().trim().min(1).max(255),
  email: z.string().trim().toLowerCase().email().max(255),
  // bcrypt only uses the first 72 bytes, so cap the length
  password: z.string().min(8).max(72),
});

export const userUpdateSchema = userCreateSchema
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

// ---- rooms ----
export const roomCreateSchema = z.object({
  name: z.string().trim().min(1).max(255),
  capacity: z.number().int().positive().max(2_147_483_647),
});

export const roomUpdateSchema = roomCreateSchema
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

// ---- bookings ----
// A booking can't start in the past (evaluated per parse, so "today" is always current)
const startDateSchema = dateSchema.refine((s) => s >= todayIso(), {
  message: 'start_date cannot be in the past',
});

const bookingBaseSchema = z.object({
  room: z.number().int().positive(),
  start_date: startDateSchema,
  end_date: dateSchema,
});

export const bookingCreateSchema = bookingBaseSchema.refine((d) => d.end_date >= d.start_date, {
  message: 'end_date must be on or after start_date',
  path: ['end_date'],
});

export const bookingUpdateSchema = bookingBaseSchema
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });
