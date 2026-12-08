import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { daysFromToday } from '../helpers/dates.js';
import { closeDb, createBooking, createRoom, createUser, pool, resetDb } from '../helpers/db.js';

const app = createApp();
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

const count = async (table: 'users' | 'rooms' | 'bookings') =>
  (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n as number;

describe('Injection', () => {
  beforeEach(resetDb);
  afterAll(closeDb);

  it('SC-01 SQL injection payloads are rejected or stored as plain text, and the tables stay intact', async () => {
    const alice = await createUser({ email: 'alice@example.com', password: 'password123' });
    const room = await createRoom('Suite Port', 3);
    await createBooking({
      user: alice.id,
      room: room.id,
      start: daysFromToday(5),
      end: daysFromToday(6),
    });

    // 1. Login bypass attempts never produce a token
    const loginPayloads = [
      { email: "' OR '1'='1", password: 'x' },
      { email: "alice@example.com' --", password: 'x' },
      { email: "x'--@example.com", password: "' OR '1'='1" },
      { email: 'alice@example.com', password: "' OR '1'='1' --" },
      { email: 'alice@example.com', password: "x'; DROP TABLE users; --" },
    ];
    for (const payload of loginPayloads) {
      const res = await request(app).post('/api/auth/login').send(payload);
      expect([400, 401], JSON.stringify(payload)).toContain(res.status);
      expect(res.body).not.toHaveProperty('token');
    }

    // 2. Query string, path and date parameters are validated before reaching SQL
    const injected = encodeURIComponent('1 OR 1=1');
    const dropped = encodeURIComponent('1; DROP TABLE bookings; --');

    const needingToken = [
      `/api/bookings?room=${injected}`,
      `/api/bookings?room=${dropped}`,
      `/api/bookings/${injected}`,
      `/api/bookings/${dropped}`,
    ];
    for (const path of needingToken) {
      const res = await request(app).get(path).set(bearer(alice.token));
      expect(res.status, path).toBe(400);
    }

    const publicPaths = [
      `/api/rooms/${injected}`,
      `/api/rooms/${dropped}`,
      `/api/rooms/${injected}/bookings`,
      `/api/rooms/available?start=${encodeURIComponent("2026-01-01' OR '1'='1")}&end=2026-01-02`,
    ];
    for (const path of publicPaths) {
      expect((await request(app).get(path)).status, path).toBe(400);
    }

    // 3. Payloads in text fields are stored as plain text (queries are parameterised)
    const nastyUsername = "Robert'); DROP TABLE users; --";
    const signup = await request(app)
      .post('/api/users')
      .send({ username: nastyUsername, email: 'bobby@example.com', password: 'password123' });
    expect(signup.status).toBe(201);
    expect(signup.body.username).toBe(nastyUsername);

    const nastyRoom = "'); DELETE FROM rooms; --";
    const created = await request(app)
      .post('/api/rooms')
      .set(bearer(alice.token))
      .send({ name: nastyRoom, capacity: 2 });
    expect(created.status).toBe(201);
    expect(created.body.name).toBe(nastyRoom);

    // 4. Nothing was dropped or deleted
    expect(await count('users')).toBe(2);
    expect(await count('rooms')).toBe(2);
    expect(await count('bookings')).toBe(1);
  });

  it('SC-13 HTML and script payloads are stored as inert text, and the frontend never injects raw HTML', async () => {
    const payloads = ['<script>alert("xss")</script>', '<img src=x onerror=alert(1)>'];

    for (const [i, payload] of payloads.entries()) {
      const email = `xss${i}@example.com`;

      const signup = await request(app)
        .post('/api/users')
        .send({ username: payload, email, password: 'password123' });
      expect(signup.status).toBe(201);
      expect(signup.body.username).toBe(payload); // stored verbatim, never interpreted

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'password123' });
      const me = await request(app).get('/api/auth/me').set(bearer(login.body.token));

      expect(me.body.username).toBe(payload);
      // Served as JSON that browsers must not sniff as HTML
      expect(me.headers['content-type']).toMatch(/^application\/json/);
      expect(me.headers['x-content-type-options']).toBe('nosniff');
    }

    // React escapes text by default; the only way around it is dangerouslySetInnerHTML
    const webSrc = fileURLToPath(new URL('../../../web/src', import.meta.url));
    const offenders = (readdirSync(webSrc, { recursive: true }) as string[])
      .filter((f) => /\.(tsx?|jsx?)$/.test(f) && !/\.test\./.test(f))
      .filter((f) => readFileSync(join(webSrc, f), 'utf8').includes('dangerouslySetInnerHTML'));
    expect(offenders).toEqual([]);
  });
});
