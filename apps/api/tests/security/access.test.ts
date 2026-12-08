import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { daysFromToday } from '../helpers/dates.js';
import { closeDb, createBooking, createRoom, createUser, pool, resetDb } from '../helpers/db.js';

const app = createApp();
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

type Method = 'get' | 'post' | 'patch' | 'delete';

describe('Access control', () => {
  beforeEach(resetDb);
  afterAll(closeDb);

  it('SC-04 every protected route returns 401 without a token, and the public ones stay public', async () => {
    const protectedRoutes: [Method, string][] = [
      ['get', '/api/auth/me'],
      ['get', '/api/bookings'],
      ['post', '/api/bookings'],
      ['get', '/api/bookings/1'],
      ['patch', '/api/bookings/1'],
      ['delete', '/api/bookings/1'],
      ['get', '/api/users/1'],
      ['patch', '/api/users/1'],
      ['delete', '/api/users/1'],
      ['post', '/api/rooms'],
      ['patch', '/api/rooms/1'],
      ['delete', '/api/rooms/1'],
    ];
    for (const [method, path] of protectedRoutes) {
      const res = await request(app)[method](path);
      expect(res.status, `${method.toUpperCase()} ${path}`).toBe(401);
    }

    const publicRoutes: [Method, string][] = [
      ['get', '/api/health'],
      ['get', '/api/rooms'],
      ['get', '/api/rooms/1'],
      ['get', '/api/rooms/1/bookings'],
      ['get', `/api/rooms/available?start=${daysFromToday(1)}&end=${daysFromToday(2)}`],
      ['post', '/api/users'], // signup
      ['post', '/api/auth/login'],
    ];
    for (const [method, path] of publicRoutes) {
      const res = await request(app)[method](path);
      expect(res.status, `${method.toUpperCase()} ${path}`).not.toBe(401);
    }

    // The list of all users must not exist (it would let anyone harvest emails)
    await createUser();
    const list = await request(app).get('/api/users');
    expect([401, 404]).toContain(list.status);
  });

  it("SC-05 a user cannot read, modify or cancel another user's data", async () => {
    const alice = await createUser();
    const bob = await createUser({ username: 'bob' });
    const room = await createRoom();
    const bobsBooking = await createBooking({
      user: bob.id,
      room: room.id,
      start: daysFromToday(10),
      end: daysFromToday(12),
    });
    const asAlice = (method: Method, path: string) =>
      request(app)[method](path).set(bearer(alice.token));

    // Bookings: Bob's booking looks like it doesn't exist for Alice
    expect((await asAlice('get', `/api/bookings/${bobsBooking}`)).status).toBe(404);
    expect(
      (await asAlice('patch', `/api/bookings/${bobsBooking}`).send({ end_date: daysFromToday(15) }))
        .status,
    ).toBe(404);
    expect((await asAlice('delete', `/api/bookings/${bobsBooking}`)).status).toBe(404);
    expect((await asAlice('get', '/api/bookings')).body).toEqual([]);

    const booking = await pool.query('SELECT user_id, end_date FROM bookings WHERE id = $1', [
      bobsBooking,
    ]);
    expect(booking.rows).toEqual([{ user_id: bob.id, end_date: daysFromToday(12) }]);

    // Accounts: read, update (including the password) and delete are forbidden
    expect((await asAlice('get', `/api/users/${bob.id}`)).status).toBe(403);
    expect(
      (await asAlice('patch', `/api/users/${bob.id}`).send({ username: 'hacked' })).status,
    ).toBe(403);
    expect(
      (await asAlice('patch', `/api/users/${bob.id}`).send({ password: 'hacked-password' })).status,
    ).toBe(403);
    expect((await asAlice('delete', `/api/users/${bob.id}`)).status).toBe(403);

    // Bob's account is untouched and Bob can still log in with his own password
    const row = await pool.query('SELECT username FROM users WHERE id = $1', [bob.id]);
    expect(row.rows[0].username).toBe('bob');
    const bobLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: bob.email, password: bob.password });
    expect(bobLogin.status).toBe(200);

    // Control: Alice can read her own account
    expect((await asAlice('get', `/api/users/${alice.id}`)).status).toBe(200);
  });

  it('SC-06 extra fields in request bodies are ignored (mass assignment)', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const room = await createRoom();
    const asAlice = (method: Method, path: string) =>
      request(app)[method](path).set(bearer(alice.token));

    // Signup cannot choose its id or give itself privileges
    const signup = await request(app).post('/api/users').send({
      username: 'mallory',
      email: 'mallory@example.com',
      password: 'password123',
      id: 999,
      role: 'admin',
      isAdmin: true,
    });
    expect(signup.status).toBe(201);
    expect(signup.body.id).not.toBe(999);
    expect(signup.body).not.toHaveProperty('role');
    expect(signup.body).not.toHaveProperty('isAdmin');
    expect((await pool.query('SELECT 1 FROM users WHERE id = 999')).rowCount).toBe(0);

    // A booking's id, owner and creation date come from the server
    const booking = await asAlice('post', '/api/bookings').send({
      room: room.id,
      start_date: daysFromToday(10),
      end_date: daysFromToday(11),
      id: 999,
      user: bob.id,
      user_id: bob.id,
      created_at: '2000-01-01T00:00:00Z',
    });
    expect(booking.status).toBe(201);
    expect(booking.body.id).not.toBe(999);
    expect(booking.body.user).toBe(alice.id);

    const row = await pool.query('SELECT user_id, created_at FROM bookings WHERE id = $1', [
      booking.body.id,
    ]);
    expect(row.rows[0].user_id).toBe(alice.id);
    expect(Date.now() - row.rows[0].created_at.getTime()).toBeLessThan(60_000);

    // PATCH ignores unknown fields, and a body made only of unknown fields is rejected
    const rename = await asAlice('patch', `/api/users/${alice.id}`).send({
      username: 'alice2',
      id: 999,
    });
    expect(rename.status).toBe(200);
    expect(rename.body).toMatchObject({ id: alice.id, username: 'alice2' });
    expect((await asAlice('patch', `/api/users/${alice.id}`).send({ id: 999 })).status).toBe(400);

    const moved = await asAlice('patch', `/api/bookings/${booking.body.id}`).send({
      end_date: daysFromToday(12),
      user: bob.id,
    });
    expect(moved.status).toBe(200);
    expect(moved.body.user).toBe(alice.id);
  });

  // OPEN FINDING F-01. There is no admin role, so any logged-in user can change the hotel's rooms.
  // This test describes the SECURE behaviour. `it.fails` makes Vitest report it as passing while the
  // weakness exists; it will start failing once a role check is added (then remove `.fails`).
  it.fails('SC-14 [FINDING F-01] a normal user cannot create, modify or delete rooms', async () => {
    const user = await createUser();
    const room = await createRoom('Chambre Jardin', 2);
    const asUser = (method: Method, path: string) =>
      request(app)[method](path).set(bearer(user.token));

    expect(
      (await asUser('post', '/api/rooms').send({ name: 'Intruder', capacity: 1 })).status,
    ).toBe(403);
    expect((await asUser('patch', `/api/rooms/${room.id}`).send({ capacity: 50 })).status).toBe(
      403,
    );
    expect((await asUser('delete', `/api/rooms/${room.id}`)).status).toBe(403);
  });
});
