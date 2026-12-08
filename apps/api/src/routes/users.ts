import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requireSelf } from '../middleware/auth.js';
import {
  userCreateSchema as createSchema,
  userUpdateSchema as updateSchema,
} from '../lib/schemas.js';

export const usersRouter = Router();

const SALT_ROUNDS = 12;
// Never select the password column in responses
const PUBLIC_COLUMNS = 'id, username, email';

const idSchema = z.coerce.number().int().positive();

const isUniqueViolation = (err: unknown) => (err as { code?: string })?.code === '23505';

// GET /api/users/:id
usersRouter.get('/:id', requireAuth, requireSelf, async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: 'Invalid id' });

    const { rows } = await query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [id.data]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/users
usersRouter.post('/', async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors });
    }

    const { username, email, password } = parsed.data;
    const hash = await bcrypt.hash(password, SALT_ROUNDS);

    const { rows } = await query(
      `INSERT INTO users (username, email, password) VALUES ($1, $2, $3) RETURNING ${PUBLIC_COLUMNS}`,
      [username, email, hash],
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(409).json({ error: 'Email already in use' });
    next(err);
  }
});

// PATCH /api/users/:id  (any subset of username, email, password)
usersRouter.patch('/:id', requireAuth, requireSelf, async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: 'Invalid id' });

    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const { password, ...rest } = parsed.data;
    const sets: string[] = [];
    const values: unknown[] = [];

    // Column names come from the validated zod keys, never from raw user input
    for (const [column, value] of Object.entries(rest)) {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    }
    if (password) {
      values.push(await bcrypt.hash(password, SALT_ROUNDS));
      sets.push(`password = $${values.length}`);
    }

    values.push(id.data);
    const { rows } = await query(
      `UPDATE users SET ${sets.join(', ')} WHERE id = $${values.length} RETURNING ${PUBLIC_COLUMNS}`,
      values,
    );
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });

    res.json(rows[0]);
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(409).json({ error: 'Email already in use' });
    next(err);
  }
});

// DELETE /api/users/:id
usersRouter.delete('/:id', requireAuth, requireSelf, async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: 'Invalid id' });

    const { rowCount } = await query('DELETE FROM users WHERE id = $1', [id.data]);
    if (rowCount === 0) return res.status(404).json({ error: 'User not found' });

    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
