import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import {
  roomCreateSchema as createSchema,
  roomUpdateSchema as updateSchema,
  dateSchema,
} from '../lib/schemas.js';

export const roomsRouter = Router();

const idSchema = z.coerce.number().int().positive();

const availabilitySchema = z
  .object({ start: dateSchema, end: dateSchema })
  .refine((d) => d.end >= d.start, { message: 'end must be on or after start', path: ['end'] });

const isForeignKeyViolation = (err: unknown) => (err as { code?: string })?.code === '23503';

// GET /api/rooms
roomsRouter.get('/', async (_req, res, next) => {
  try {
    const { rows } = await query('SELECT id, name, capacity FROM rooms ORDER BY id');
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// GET /api/rooms/available?start=2026-12-10&end=2026-12-12   (public)
roomsRouter.get('/available', async (req, res, next) => {
  try {
    const parsed = availabilitySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid dates' });

    const { start, end } = parsed.data;
    const { rows } = await query(
      `SELECT r.id, r.name, r.capacity
       FROM rooms r
       WHERE NOT EXISTS (
         SELECT 1 FROM bookings b
         WHERE b.room_id = r.id AND b.start_date <= $2 AND b.end_date >= $1
       )
       ORDER BY r.id`,
      [start, end],
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// GET /api/rooms/:id/bookings  (public: returns dates only, never who booked)
roomsRouter.get('/:id/bookings', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: 'Invalid id' });

    const { rows } = await query(
      `SELECT start_date, end_date FROM bookings
       WHERE room_id = $1 AND end_date >= CURRENT_DATE
       ORDER BY start_date`,
      [id.data],
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// GET /api/rooms/:id
roomsRouter.get('/:id', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: 'Invalid id' });

    const { rows } = await query('SELECT id, name, capacity FROM rooms WHERE id = $1', [id.data]);
    if (rows.length === 0) return res.status(404).json({ error: 'Room not found' });

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/rooms
roomsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors });
    }

    const { name, capacity } = parsed.data;
    const { rows } = await query(
      'INSERT INTO rooms (name, capacity) VALUES ($1, $2) RETURNING id, name, capacity',
      [name, capacity],
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/rooms/:id  (any subset of name, capacity)
roomsRouter.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: 'Invalid id' });

    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const sets: string[] = [];
    const values: unknown[] = [];

    // Column names come from the validated zod keys (unknown keys are stripped), never raw input
    for (const [column, value] of Object.entries(parsed.data)) {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    }

    values.push(id.data);
    const { rows } = await query(
      `UPDATE rooms SET ${sets.join(', ')} WHERE id = $${values.length} RETURNING id, name, capacity`,
      values,
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Room not found' });

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/rooms/:id
roomsRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: 'Invalid id' });

    const { rowCount } = await query('DELETE FROM rooms WHERE id = $1', [id.data]);
    if (rowCount === 0) return res.status(404).json({ error: 'Room not found' });

    res.status(204).end();
  } catch (err) {
    // Another table (e.g. bookings) still references this room
    if (isForeignKeyViolation(err)) {
      return res.status(409).json({ error: 'Room is referenced by other records' });
    }
    next(err);
  }
});
