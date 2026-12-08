import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { closeDb, createUser, pool, resetDb } from '../helpers/db.js';

const app = createApp();
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Users and authentication', () => {
  beforeEach(resetDb);
  afterAll(closeDb);

  it('IT-01 signup creates the user, never returns the password and stores a bcrypt hash', async () => {
    const res = await request(app)
      .post('/api/users')
      .send({ username: 'alice', email: 'alice@example.com', password: 'supersecret123' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ username: 'alice', email: 'alice@example.com' });
    expect(res.body.id).toEqual(expect.any(Number));
    expect(res.body).not.toHaveProperty('password');
    expect(JSON.stringify(res.body)).not.toContain('supersecret123');

    const { rows } = await pool.query('SELECT password FROM users WHERE email = $1', [
      'alice@example.com',
    ]);
    expect(rows[0].password).not.toBe('supersecret123');
    expect(rows[0].password).toMatch(/^\$2[aby]\$/);

    // Invalid input is rejected before reaching the database
    const weak = await request(app)
      .post('/api/users')
      .send({ username: 'bob', email: 'bob@example.com', password: 'short' });
    expect(weak.status).toBe(400);
  });

  it('IT-02 signup rejects a duplicate email, whatever its case', async () => {
    await createUser({ email: 'alice@example.com' });

    const res = await request(app)
      .post('/api/users')
      .send({ username: 'other', email: 'Alice@Example.com', password: 'password123' });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Email already in use');

    const { rows } = await pool.query('SELECT count(*)::int AS n FROM users');
    expect(rows[0].n).toBe(1);
  });

  it('IT-03 login returns a token for valid credentials and a generic 401 otherwise', async () => {
    const user = await createUser({ email: 'bob@example.com', password: 'password123' });

    const ok = await request(app)
      .post('/api/auth/login')
      .send({ email: 'BOB@example.com', password: 'password123' });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toEqual(expect.any(String));
    expect(ok.body.user).toEqual({
      id: user.id,
      username: user.username,
      email: 'bob@example.com',
    });

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bob@example.com', password: 'wrong-password' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'password123' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    // Same answer in both cases, so the API doesn't reveal which emails exist
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it('IT-04 /auth/me returns the logged-in user and requires a valid token', async () => {
    const user = await createUser();

    const ok = await request(app).get('/api/auth/me').set(bearer(user.token));
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ id: user.id, username: user.username, email: user.email });

    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set(bearer('not.a.token'))).status).toBe(401);
  });
});
