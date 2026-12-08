import { Router } from 'express';
import type { Response } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { handleConstraintError } from '../lib/pgErrors.js';
import {
  bookingCreateSchema as createSchema,
  bookingUpdateSchema as updateSchema,
  dateSchema,
  todayIso,
} from '../lib/schemas.js';

export const bookingsRouter = Router();

// Every booking route requires a logged-in user
bookingsRouter.use(requireAuth);

// API field names -> database columns (responses expose `user` and `room`)
const COLUMNS = 'id, user_id AS "user", room_id AS room, start_date, end_date, created_at';
const COLUMN_FOR = { room: 'room_id', start_date: 'start_date', end_date: 'end_date' } as const;

const idSchema = z.coerce.number().int().positive();

const filterSchema = z.object({
  room: z.coerce.number().int().positive().optional(),
});

// GET /api/bookings?room=2   (your own bookings; room filter optional)
bookingsRouter.get('/', async (req, res, next) => {
  try {
    const filters = filterSchema.safeParse(req.query);
    if (!filters.success) return res.status(400).json({ error: 'Invalid filter' });

    const values: unknown[] = [req.auth!.userId];
    let where = 'WHERE b.user_id = $1';
    if (filters.data.room !== undefined) {
      values.push(filters.data.room);
      where += ` AND b.room_id = $${values.length}`;
    }

    const { rows } = await query(
      `SELECT b.id, b.user_id AS "user", b.room_id AS room,
              r.name AS room_name, r.capacity AS room_capacity,
              b.start_date, b.end_date, b.created_at
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
       ${where}
       ORDER BY b.start_date, b.id`,
      values,
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// GET /api/bookings/:id
bookingsRouter.get('/:id', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: 'Invalid id' });

    const { rows } = await query(`SELECT ${COLUMNS} FROM bookings WHERE id = $1 AND user_id = $2`, [
      id.data,
      req.auth!.userId,
    ]);
    if (rows.length === 0) return res.status(404).json({ error: 'Booking not found' });

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/bookings   body: { room, start_date, end_date }
bookingsRouter.post('/', async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors });
    }

    const { room, start_date, end_date } = parsed.data;
    const { rows } = await query(
      `INSERT INTO bookings (user_id, room_id, start_date, end_date)
       VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
      [req.auth!.userId, room, start_date, end_date],
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (handleConstraintError(err, res)) return;
    next(err);
  }
});

// PATCH /api/bookings/:id   (any subset of room, start_date, end_date; upcoming bookings only)
bookingsRouter.patch('/:id', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: 'Invalid id' });

    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const sets: string[] = [];
    const values: unknown[] = [];

    // Column names come from a fixed map keyed by validated zod keys, never raw input
    for (const [key, value] of Object.entries(parsed.data) as [
      keyof typeof COLUMN_FOR,
      unknown,
    ][]) {
      values.push(value);
      sets.push(`${COLUMN_FOR[key]} = $${values.length}`);
    }

    const userId = req.auth!.userId;
    values.push(id.data, userId, todayIso());
    const n = values.length;

    // The WHERE clause sees the OLD row, so a stay that already started can't be changed,
    // and check + update happen atomically
    const { rows } = await query(
      `UPDATE bookings SET ${sets.join(', ')}
       WHERE id = $${n - 2} AND user_id = $${n - 1} AND start_date > $${n}
       RETURNING ${COLUMNS}`,
      values,
    );
    if (rows.length > 0) return res.json(rows[0]);

    // Nothing updated: tell "already started" apart from "doesn't exist / not yours"
    const existing = await query('SELECT 1 FROM bookings WHERE id = $1 AND user_id = $2', [
      id.data,
      userId,
    ]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Only upcoming bookings can be modified' });
    }
    res.status(404).json({ error: 'Booking not found' });
  } catch (err) {
    if (handleConstraintError(err, res)) return;
    next(err);
  }
});

// DELETE /api/bookings/:id  (only your own, and only before the stay starts)
bookingsRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: 'Invalid id' });

    const userId = req.auth!.userId;

    // The date check lives in the WHERE clause, so check and delete happen atomically
    const { rowCount } = await query(
      'DELETE FROM bookings WHERE id = $1 AND user_id = $2 AND start_date > $3',
      [id.data, userId, todayIso()],
    );
    if (rowCount === 1) return res.status(204).end();

    // Nothing deleted: tell "already started" apart from "doesn't exist / not yours"
    const { rows } = await query('SELECT 1 FROM bookings WHERE id = $1 AND user_id = $2', [
      id.data,
      userId,
    ]);
    if (rows.length > 0) {
      return res.status(409).json({ error: 'Only upcoming bookings can be cancelled' });
    }
    res.status(404).json({ error: 'Booking not found' });
  } catch (err) {
    next(err);
  }
});
