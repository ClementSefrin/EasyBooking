import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { closeDb, pool, resetDb } from '../helpers/db.js';

const app = createApp();
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Data exposure and error handling', () => {
  beforeEach(resetDb);
  afterEach(() => vi.restoreAllMocks());
  afterAll(closeDb);

  it('SC-07 passwords and hashes never appear in responses, and are stored salted and hashed', async () => {
    const plain = 'MyS3cretPassword!';
    const newPassword = 'AnotherS3cret!';

    const signup = await request(app)
      .post('/api/users')
      .send({ username: 'alice', email: 'alice@example.com', password: plain });
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: plain });
    const token = login.body.token as string;
    const id = signup.body.id as number;

    const me = await request(app).get('/api/auth/me').set(bearer(token));
    const read = await request(app).get(`/api/users/${id}`).set(bearer(token));
    const rename = await request(app)
      .patch(`/api/users/${id}`)
      .set(bearer(token))
      .send({ username: 'alice2' });
    const change = await request(app)
      .patch(`/api/users/${id}`)
      .set(bearer(token))
      .send({ password: newPassword });

    for (const [label, res] of Object.entries({ signup, login, me, read, rename, change })) {
      expect(res.status, label).toBeLessThan(300);
      const text = JSON.stringify(res.body);
      expect(text, label).not.toContain(plain);
      expect(text, label).not.toContain(newPassword);
      expect(text, label).not.toMatch(/\$2[aby]\$/); // bcrypt hash prefix
      expect(text.toLowerCase(), label).not.toContain('"password"');
    }

    // Error responses don't echo the submitted password either
    const invalid = await request(app)
      .post('/api/users')
      .send({ username: 'x', email: 'not-an-email', password: plain });
    expect(invalid.status).toBe(400);
    expect(invalid.text).not.toContain(plain);

    // Stored as bcrypt hashes, and the changed password was re-hashed
    const stored = await pool.query('SELECT password FROM users WHERE id = $1', [id]);
    expect(stored.rows[0].password).toMatch(/^\$2[aby]\$\d{2}\$.{53}$/);
    expect(stored.rows[0].password).not.toBe(newPassword);
    expect(
      (
        await request(app)
          .post('/api/auth/login')
          .send({ email: 'alice@example.com', password: plain })
      ).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/auth/login')
          .send({ email: 'alice@example.com', password: newPassword })
      ).status,
    ).toBe(200);

    // Two users with the same password get different hashes (random salt)
    const second = await request(app)
      .post('/api/users')
      .send({ username: 'bob', email: 'bob@example.com', password: newPassword });
    expect(second.status).toBe(201);
    const hashes = (await pool.query('SELECT password FROM users ORDER BY id')).rows.map(
      (r) => r.password,
    );
    expect(hashes).toHaveLength(2);
    expect(hashes[0]).not.toBe(hashes[1]);
  });

  it('SC-11 server errors and unknown routes reveal no internal details', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(pool, 'query').mockRejectedValueOnce(
      new Error(
        'connection to server at "10.0.0.5", port 5432 failed: password authentication failed for user "postgres"',
      ),
    );

    // A database failure becomes a generic 500
    const failure = await request(app).get('/api/rooms');
    expect(failure.status).toBe(500);
    expect(failure.body).toEqual({ error: 'Internal server error' });
    for (const secret of [
      '10.0.0.5',
      'postgres',
      'authentication',
      'stack',
      'node_modules',
      '.ts:',
    ]) {
      expect(failure.text).not.toContain(secret);
    }

    // Unknown routes get a generic 404, and the framework is not advertised
    const unknown = await request(app).get('/api/does-not-exist');
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ error: 'Not found' });
    expect(unknown.headers['x-powered-by']).toBeUndefined();
  });

  it('SC-12 malformed or oversized request bodies get a clean 4xx, not a 500', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const malformed = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "a@b.co", "password": ');
    expect(malformed.status).toBe(400);
    expect(Object.keys(malformed.body)).toEqual(['error']);
    expect(malformed.text).not.toMatch(/SyntaxError|node_modules|\bat\s.+\(/);

    const huge = await request(app)
      .post('/api/users')
      .send({ username: 'x'.repeat(200_000), email: 'a@b.co', password: 'password123' });
    expect(huge.status).toBe(413);
    expect(Object.keys(huge.body)).toEqual(['error']);

    // Body sent as plain text is not parsed: a validation error, not a crash
    const wrongType = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'text/plain')
      .send('email=a@b.co');
    expect(wrongType.status).toBe(400);
  });
});
