import bcrypt from 'bcryptjs';
import { assertTestDatabase } from './env.js';
import { pool } from '../../src/db.js';
import { signToken } from '../../src/middleware/auth.js';

assertTestDatabase();

export { pool };

export const resetDb = () => pool.query('TRUNCATE bookings, rooms, users RESTART IDENTITY CASCADE');
export const closeDb = () => pool.end();

let counter = 0;

export async function createUser(
  overrides: Partial<{ username: string; email: string; password: string }> = {},
) {
  const n = ++counter;
  const username = overrides.username ?? `user${n}`;
  const email = overrides.email ?? `user${n}@example.com`;
  const password = overrides.password ?? 'password123';
  const hash = await bcrypt.hash(password, 4); // low cost: fast tests

  const { rows } = await pool.query(
    'INSERT INTO users (username, email, password) VALUES ($1, $2, $3) RETURNING id',
    [username, email, hash],
  );
  const id = rows[0].id as number;
  return { id, username, email, password, token: signToken(id, 3600) };
}

export async function createRoom(name = `Room ${++counter}`, capacity = 2) {
  const { rows } = await pool.query(
    'INSERT INTO rooms (name, capacity) VALUES ($1, $2) RETURNING id',
    [name, capacity],
  );
  return { id: rows[0].id as number, name, capacity };
}

// Inserts directly (bypasses API rules), so tests can create past or in-progress bookings
export async function createBooking(b: { user: number; room: number; start: string; end: string }) {
  const { rows } = await pool.query(
    'INSERT INTO bookings (user_id, room_id, start_date, end_date) VALUES ($1, $2, $3, $4) RETURNING id',
    [b.user, b.room, b.start, b.end],
  );
  return rows[0].id as number;
}
