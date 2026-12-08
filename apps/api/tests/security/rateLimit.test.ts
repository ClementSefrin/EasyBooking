import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closeDb, createUser, resetDb } from '../helpers/db.js';

const LIMIT = 5;

describe('Login rate limiting', () => {
  let app: Express;

  beforeAll(async () => {
    process.env.LOGIN_RATE_LIMIT = String(LIMIT);
    const { createApp } = await import('../../src/app.js');
    app = createApp();
  });
  beforeEach(resetDb);
  afterAll(async () => {
    process.env.LOGIN_RATE_LIMIT = '1000';
    await closeDb();
  });

  it('SC-08 login is blocked after too many attempts, even with the right password', async () => {
    const alice = await createUser({ email: 'alice@example.com', password: 'password123' });
    const login = (password: string) =>
      request(app).post('/api/auth/login').send({ email: alice.email, password });

    for (let attempt = 1; attempt <= LIMIT; attempt++) {
      expect((await login('wrong-password')).status, `attempt ${attempt}`).toBe(401);
    }

    const blocked = await login('password123');
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: 'Too many login attempts, try again later' });
    expect(blocked.body).not.toHaveProperty('token');

    // Only login is limited
    expect((await request(app).get('/api/health')).status).toBe(200);
  });
});
