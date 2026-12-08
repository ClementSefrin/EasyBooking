import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { closeDb, createBooking, createRoom, createUser, pool, resetDb } from '../helpers/db.js';
import { daysFromToday } from '../helpers/dates.js';

const app = createApp();
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

const postBooking = (token: string, body: Record<string, unknown>) =>
  request(app).post('/api/bookings').set(bearer(token)).send(body);

const bookingExists = async (id: number) =>
  (await pool.query('SELECT 1 FROM bookings WHERE id = $1', [id])).rowCount === 1;

describe('Bookings', () => {
  beforeEach(resetDb);
  afterAll(closeDb);

  it('IT-05 booking takes the user from the token and ignores a user sent in the body', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const room = await createRoom('Chambre Jardin', 2);
    const body = { room: room.id, start_date: daysFromToday(10), end_date: daysFromToday(12) };

    const res = await postBooking(alice.token, { ...body, user: bob.id });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ user: alice.id, ...body });

    const { rows } = await pool.query('SELECT user_id FROM bookings WHERE id = $1', [res.body.id]);
    expect(rows[0].user_id).toBe(alice.id);

    // No token, no booking
    const anonymous = await request(app).post('/api/bookings').send(body);
    expect(anonymous.status).toBe(401);
  });

  it('IT-06 overlapping bookings on the same room are refused, adjacent ones are accepted', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const room = await createRoom();
    const other = await createRoom();

    const first = await postBooking(alice.token, {
      room: room.id,
      start_date: daysFromToday(10),
      end_date: daysFromToday(12),
    });
    expect(first.status).toBe(201);

    // Overlaps in the middle
    const middle = await postBooking(bob.token, {
      room: room.id,
      start_date: daysFromToday(11),
      end_date: daysFromToday(13),
    });
    expect(middle.status).toBe(409);
    expect(middle.body.error).toBe('Room is already booked for these dates');

    // The end day is occupied too (inclusive dates)
    const sameEndDay = await postBooking(bob.token, {
      room: room.id,
      start_date: daysFromToday(12),
      end_date: daysFromToday(14),
    });
    expect(sameEndDay.status).toBe(409);

    // The day after is free
    const dayAfter = await postBooking(bob.token, {
      room: room.id,
      start_date: daysFromToday(13),
      end_date: daysFromToday(14),
    });
    expect(dayAfter.status).toBe(201);

    // Same dates in another room are free
    const otherRoom = await postBooking(bob.token, {
      room: other.id,
      start_date: daysFromToday(10),
      end_date: daysFromToday(12),
    });
    expect(otherRoom.status).toBe(201);
  });

  it('IT-07 booking an unknown room returns 400', async () => {
    const alice = await createUser();

    const res = await postBooking(alice.token, {
      room: 9999,
      start_date: daysFromToday(10),
      end_date: daysFromToday(12),
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Room or user does not exist');
  });

  it("IT-08 listing returns only the caller's bookings, with room details", async () => {
    const alice = await createUser();
    const bob = await createUser();
    const port = await createRoom('Suite Port', 3);
    const jardin = await createRoom('Chambre Jardin', 2);

    await createBooking({
      user: alice.id,
      room: port.id,
      start: daysFromToday(5),
      end: daysFromToday(7),
    });
    await createBooking({
      user: alice.id,
      room: jardin.id,
      start: daysFromToday(20),
      end: daysFromToday(21),
    });
    await createBooking({
      user: bob.id,
      room: port.id,
      start: daysFromToday(30),
      end: daysFromToday(31),
    });

    const res = await request(app).get('/api/bookings').set(bearer(alice.token));

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.every((b: { user: number }) => b.user === alice.id)).toBe(true);

    const suitePort = res.body.find((b: { room: number }) => b.room === port.id);
    expect(suitePort).toMatchObject({
      room_name: 'Suite Port',
      room_capacity: 3,
      start_date: daysFromToday(5),
      end_date: daysFromToday(7),
    });
    expect(Number.isNaN(Date.parse(suitePort.created_at))).toBe(false);

    // Room filter
    const filtered = await request(app)
      .get(`/api/bookings?room=${jardin.id}`)
      .set(bearer(alice.token));
    expect(filtered.body).toHaveLength(1);
    expect(filtered.body[0].room_name).toBe('Chambre Jardin');

    expect((await request(app).get('/api/bookings')).status).toBe(401);
  });

  it('IT-09 only upcoming bookings of the caller can be cancelled', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const book = async (owner: { id: number }, start: number, end: number) =>
      createBooking({
        user: owner.id,
        room: (await createRoom()).id,
        start: daysFromToday(start),
        end: daysFromToday(end),
      });
    const cancel = (token: string, id: number | string) =>
      request(app).delete(`/api/bookings/${id}`).set(bearer(token));

    const upcoming = await book(alice, 5, 7);
    const ongoing = await book(alice, -1, 1);
    const startsToday = await book(alice, 0, 2);
    const past = await book(alice, -10, -8);
    const bobs = await book(bob, 5, 7);

    // Upcoming: cancelled
    expect((await cancel(alice.token, upcoming)).status).toBe(204);
    expect(await bookingExists(upcoming)).toBe(false);

    // Already started, started today, or finished: refused and kept
    for (const id of [ongoing, startsToday, past]) {
      const res = await cancel(alice.token, id);
      expect(res.status).toBe(409);
      expect(res.body.error).toBe('Only upcoming bookings can be cancelled');
      expect(await bookingExists(id)).toBe(true);
    }

    // Someone else's booking looks like it doesn't exist
    expect((await cancel(alice.token, bobs)).status).toBe(404);
    expect(await bookingExists(bobs)).toBe(true);

    expect((await cancel(alice.token, 9999)).status).toBe(404);
    expect((await cancel(alice.token, 'abc')).status).toBe(400);
    expect((await request(app).delete(`/api/bookings/${bobs}`)).status).toBe(401);
  });

  it('IT-10 only upcoming bookings of the caller can be modified', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const roomA = await createRoom();
    const roomB = await createRoom();

    const upcoming = await createBooking({
      user: alice.id,
      room: roomA.id,
      start: daysFromToday(10),
      end: daysFromToday(12),
    });
    const ongoing = await createBooking({
      user: alice.id,
      room: roomB.id,
      start: daysFromToday(-1),
      end: daysFromToday(1),
    });
    const bobs = await createBooking({
      user: bob.id,
      room: roomA.id,
      start: daysFromToday(20),
      end: daysFromToday(22),
    });
    const patch = (token: string, id: number, body: Record<string, unknown>) =>
      request(app).patch(`/api/bookings/${id}`).set(bearer(token)).send(body);

    // Upcoming: modified
    const ok = await patch(alice.token, upcoming, { end_date: daysFromToday(13) });
    expect(ok.status).toBe(200);
    expect(ok.body.end_date).toBe(daysFromToday(13));

    // Already started: refused, and left unchanged
    const started = await patch(alice.token, ongoing, { end_date: daysFromToday(5) });
    expect(started.status).toBe(409);
    expect(started.body.error).toBe('Only upcoming bookings can be modified');
    const { rows } = await pool.query('SELECT end_date FROM bookings WHERE id = $1', [ongoing]);
    expect(rows[0].end_date).toBe(daysFromToday(1));

    // Someone else's booking
    expect((await patch(alice.token, bobs, { end_date: daysFromToday(25) })).status).toBe(404);

    // Moving onto another booking of the same room is refused by the database
    const clash = await patch(alice.token, upcoming, {
      start_date: daysFromToday(19),
      end_date: daysFromToday(21),
    });
    expect(clash.status).toBe(409);
  });

  it('IT-13 invalid calendar dates return 400, not a server error (regression of UT-02)', async () => {
    const alice = await createUser();
    const room = await createRoom();

    const cases = [
      { start_date: '2026-13-01', end_date: daysFromToday(12) },
      { start_date: daysFromToday(10), end_date: '2026-13-45' },
      { start_date: '2026-02-31', end_date: '2026-03-02' },
      { start_date: 'abc', end_date: daysFromToday(12) },
    ];

    for (const dates of cases) {
      const res = await postBooking(alice.token, { room: room.id, ...dates });
      expect(res.status, JSON.stringify(dates)).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    }
  });
});
