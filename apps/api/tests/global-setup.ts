import { readFileSync } from 'node:fs';
import pg from 'pg';
import { assertTestDatabase } from './helpers/env.js';

export default async function setup() {
  assertTestDatabase();

  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('DROP TABLE IF EXISTS bookings, rooms, users CASCADE');
    await client.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  } finally {
    await client.end();
  }
}
