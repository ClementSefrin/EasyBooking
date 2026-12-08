import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { jwtSecret } from '../../src/middleware/auth.js';
import { closeDb, createUser, pool, resetDb } from '../helpers/db.js';

const app = createApp();
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const me = (token: string) => request(app).get('/api/auth/me').set(bearer(token));

const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);

describe('JWT handling', () => {
  beforeEach(resetDb);
  afterAll(closeDb);

  it('SC-02 forged or tampered tokens are rejected', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const [header, , signature] = alice.token.split('.');

    const forged: Record<string, string> = {
      'alg "none"': `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ sub: String(alice.id), exp: now() + 3600 })}.`,
      'alg "None" (case trick)': `${b64url({ alg: 'None', typ: 'JWT' })}.${b64url({ sub: String(alice.id), exp: now() + 3600 })}.`,
      'payload edited, original signature': `${header}.${b64url({ sub: String(bob.id), exp: now() + 3600 })}.${signature}`,
      'signed with another secret': jwt.sign({}, 'a-completely-different-secret-0123456789', {
        algorithm: 'HS256',
        subject: String(alice.id),
        expiresIn: 3600,
      }),
      'other algorithm, right secret': jwt.sign({}, jwtSecret(), {
        algorithm: 'HS512',
        subject: String(alice.id),
        expiresIn: 3600,
      }),
      'non-numeric subject': jwt.sign({}, jwtSecret(), {
        algorithm: 'HS256',
        subject: 'abc',
        expiresIn: 3600,
      }),
      'truncated token': alice.token.slice(0, -5),
      'only two parts': alice.token.split('.').slice(0, 2).join('.'),
    };

    // Control: the genuine token works, so the 401s below are caused by the forgery
    expect((await me(alice.token)).status).toBe(200);

    for (const [label, token] of Object.entries(forged)) {
      const res = await me(token);
      expect(res.status, label).toBe(401);
      expect(res.body, label).toEqual({ error: 'Invalid or expired token' });
    }
  });

  it('SC-03 expired tokens and tokens of deleted users are refused', async () => {
    const alice = await createUser();
    const sign = (claims: object) =>
      jwt.sign(claims, jwtSecret(), { algorithm: 'HS256', subject: String(alice.id) });

    const tokens: [string, string][] = [
      ['expired a minute ago', sign({ exp: now() - 60 })],
      ['not valid yet', sign({ nbf: now() + 3600, exp: now() + 7200 })],
    ];
    for (const [label, token] of tokens) {
      expect((await me(token)).status, label).toBe(401);
      expect((await request(app).get('/api/bookings').set(bearer(token))).status, label).toBe(401);
    }

    // A genuine, unexpired token whose user no longer exists
    expect((await me(alice.token)).status).toBe(200);
    await pool.query('DELETE FROM users WHERE id = $1', [alice.id]);

    const gone = await me(alice.token);
    expect(gone.status).toBe(401);
    expect(gone.body.error).toBe('User no longer exists');
  });
});
