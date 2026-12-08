import http from 'k6/http';
import { check, sleep } from 'k6';

export const BASE = __ENV.BASE_URL || 'http://localhost:4000';
export const ROOMS = Number(__ENV.SEED_ROOMS || 1000);
export const USERS = Number(__ENV.SEED_USERS || 200);
export const PASSWORD = 'password123';

export const json = { headers: { 'Content-Type': 'application/json' } };

export const auth = (token) => ({
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
});

export const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

// 'YYYY-MM-DD' for today + n days
export const isoDate = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

// Logs in as seeded user number i (perf1@example.com ...) and returns the token
export function login(i) {
  const res = http.post(
    `${BASE}/api/auth/login`,
    JSON.stringify({ email: `perf${i}@example.com`, password: PASSWORD }),
    json,
  );
  check(res, { 'login: status is 200': (r) => r.status === 200 });
  return res.status === 200 ? res.json('token') : null;
}

// What a visitor does when browsing: room list, one room, its calendar, an availability search
export function browse(pauseSeconds) {
  const list = http.get(`${BASE}/api/rooms`, { tags: { name: 'GET /api/rooms' } });
  check(list, { 'rooms: status is 200': (r) => r.status === 200 });

  const room = randInt(1, ROOMS);
  const one = http.get(`${BASE}/api/rooms/${room}`, { tags: { name: 'GET /api/rooms/:id' } });
  check(one, { 'room: status is 200': (r) => r.status === 200 });

  const calendar = http.get(`${BASE}/api/rooms/${room}/bookings`, {
    tags: { name: 'GET /api/rooms/:id/bookings' },
  });
  check(calendar, { 'calendar: status is 200': (r) => r.status === 200 });

  const start = randInt(0, 120);
  const available = http.get(
    `${BASE}/api/rooms/available?start=${isoDate(start)}&end=${isoDate(start + randInt(0, 4))}`,
    { tags: { name: 'GET /api/rooms/available' } },
  );
  check(available, { 'availability: status is 200': (r) => r.status === 200 });

  sleep(pauseSeconds);
}
