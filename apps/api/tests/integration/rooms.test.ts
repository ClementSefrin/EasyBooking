import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { closeDb, createBooking, createRoom, createUser, resetDb } from '../helpers/db.js';
import { daysFromToday } from '../helpers/dates.js';

const app = createApp();
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Rooms', () => {
  beforeEach(resetDb);
  afterAll(closeDb);

  it('IT-11 availability excludes rooms booked in the range, boundaries included', async () => {
    const user = await createUser();
    const booked = await createRoom('Suite Port', 3);
    const free = await createRoom('Chambre Lavande', 2);
    await createBooking({
      user: user.id,
      room: booked.id,
      start: daysFromToday(10),
      end: daysFromToday(12),
    });

    const available = async (start: number, end: number) => {
      const res = await request(app).get(
        `/api/rooms/available?start=${daysFromToday(start)}&end=${daysFromToday(end)}`,
      );
      expect(res.status).toBe(200);
      return res.body.map((r: { id: number }) => r.id).sort();
    };
    const both = [booked.id, free.id].sort();

    expect(await available(11, 13)).toEqual([free.id]); // overlaps the end
    expect(await available(8, 10)).toEqual([free.id]); // touches the first day
    expect(await available(12, 12)).toEqual([free.id]); // the last day is occupied
    expect(await available(13, 15)).toEqual(both); // the day after is free
    expect(await available(5, 9)).toEqual(both); // the day before is free

    const res = await request(app).get(
      `/api/rooms/available?start=${daysFromToday(13)}&end=${daysFromToday(15)}`,
    );
    expect(res.body[0]).toEqual(
      expect.objectContaining({ name: expect.any(String), capacity: expect.any(Number) }),
    );

    // Bad input
    const reversed = await request(app).get(
      `/api/rooms/available?start=${daysFromToday(5)}&end=${daysFromToday(3)}`,
    );
    expect(reversed.status).toBe(400);
    expect((await request(app).get('/api/rooms/available')).status).toBe(400);
    expect(
      (await request(app).get('/api/rooms/available?start=2026-13-01&end=2026-13-02')).status,
    ).toBe(400);
  });

  it('IT-12 the public room calendar exposes booked dates only, never who booked', async () => {
    const user = await createUser({ email: 'secret.person@example.com' });
    const room = await createRoom();
    await createBooking({
      user: user.id,
      room: room.id,
      start: daysFromToday(5),
      end: daysFromToday(7),
    });
    await createBooking({
      user: user.id,
      room: room.id,
      start: daysFromToday(-1),
      end: daysFromToday(1),
    });
    await createBooking({
      user: user.id,
      room: room.id,
      start: daysFromToday(-10),
      end: daysFromToday(-8),
    });

    // No token on purpose
    const res = await request(app).get(`/api/rooms/${room.id}/bookings`);

    expect(res.status).toBe(200);
    // Past bookings are left out; the others are ordered by start date
    expect(res.body).toEqual([
      { start_date: daysFromToday(-1), end_date: daysFromToday(1) },
      { start_date: daysFromToday(5), end_date: daysFromToday(7) },
    ]);
    expect(JSON.stringify(res.body)).not.toContain('secret.person');

    expect((await request(app).get('/api/rooms/9999/bookings')).body).toEqual([]);
    expect((await request(app).get('/api/rooms/abc/bookings')).status).toBe(400);
  });

  it('IT-14 rooms: public reads, validated writes that require login', async () => {
    const user = await createUser();
    const create = (body: Record<string, unknown>, token?: string) => {
      const req = request(app).post('/api/rooms');
      return (token ? req.set(bearer(token)) : req).send(body);
    };

    // Creating requires a token
    expect((await create({ name: 'Suite Terrasse', capacity: 4 })).status).toBe(401);

    // Validation
    for (const bad of [
      { name: 'Suite', capacity: 0 },
      { name: 'Suite', capacity: -2 },
      { name: 'Suite', capacity: '3' },
      { name: 'Suite', capacity: 2.5 },
      { name: '', capacity: 2 },
      { capacity: 2 },
    ]) {
      expect((await create(bad, user.token)).status, JSON.stringify(bad)).toBe(400);
    }

    // Create, then read without a token
    const created = await create({ name: 'Suite Terrasse', capacity: 4 }, user.token);
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: expect.any(Number), name: 'Suite Terrasse', capacity: 4 });
    const id = created.body.id;

    const list = await request(app).get('/api/rooms');
    expect(list.status).toBe(200);
    expect(list.body).toEqual([{ id, name: 'Suite Terrasse', capacity: 4 }]);

    expect((await request(app).get(`/api/rooms/${id}`)).body.name).toBe('Suite Terrasse');
    expect((await request(app).get('/api/rooms/9999')).status).toBe(404);
    expect((await request(app).get('/api/rooms/abc')).status).toBe(400);

    // Update, then delete
    const updated = await request(app)
      .patch(`/api/rooms/${id}`)
      .set(bearer(user.token))
      .send({ capacity: 5 });
    expect(updated.status).toBe(200);
    expect(updated.body.capacity).toBe(5);

    expect((await request(app).delete(`/api/rooms/${id}`)).status).toBe(401);
    expect((await request(app).delete(`/api/rooms/${id}`).set(bearer(user.token))).status).toBe(
      204,
    );
    expect((await request(app).get(`/api/rooms/${id}`)).status).toBe(404);
  });
});
