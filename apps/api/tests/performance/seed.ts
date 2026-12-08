import bcrypt from 'bcryptjs';
import { config } from 'dotenv';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

config({ path: fileURLToPath(new URL('../../.env.perf', import.meta.url)) });

const ROOMS = Number(process.env.SEED_ROOMS ?? 1000);
const USERS = Number(process.env.SEED_USERS ?? 200);
const BOOKINGS_PER_ROOM = 50;

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set (copy apps/api/.env.perf.example to .env.perf)');

// This script DROPS tables, so it must never touch a real database
const dbName = new URL(url).pathname.slice(1);
if (!dbName.endsWith('_perf')) {
  throw new Error(`Refusing to seed "${dbName}": its name must end with "_perf"`);
}

const client = new pg.Client({ connectionString: url });
await client.connect();

try {
  console.log(`Seeding ${dbName}...`);
  await client.query('DROP TABLE IF EXISTS bookings, rooms, users CASCADE');
  await client.query(readFileSync(new URL('../../db/schema.sql', import.meta.url), 'utf8'));

  // One hash for every seeded user (cost 12, like real signups)
  const hash = bcrypt.hashSync('password123', 12);
  await client.query(
    `INSERT INTO users (username, email, password)
     SELECT 'perf' || g, 'perf' || g || '@example.com', $1 FROM generate_series(1, ${USERS}) g`,
    [hash],
  );

  await client.query(
    `INSERT INTO rooms (name, capacity)
     SELECT 'Chambre ' || g, 1 + (g % 6) FROM generate_series(1, ${ROOMS}) g`,
  );

  // Per room: 2-day bookings every 3 days, never overlapping (the DB would refuse them)
  await client.query(
    `INSERT INTO bookings (user_id, room_id, start_date, end_date)
     SELECT 1 + ((r * ${BOOKINGS_PER_ROOM} + k) % ${USERS}), r,
            current_date + (k * 3 - 60), current_date + (k * 3 - 59)
     FROM generate_series(1, ${ROOMS}) AS r, generate_series(0, ${BOOKINGS_PER_ROOM - 1}) AS k`,
  );

  await client.query('ANALYZE');

  const { rows } = await client.query(
    `SELECT (SELECT count(*) FROM users) AS users,
            (SELECT count(*) FROM rooms) AS rooms,
            (SELECT count(*) FROM bookings) AS bookings`,
  );
  console.log('Done:', rows[0]);
} finally {
  await client.end();
}
