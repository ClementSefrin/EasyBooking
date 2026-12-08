import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE, ROOMS, auth, isoDate, login, randInt } from './lib.js';

const JOURNEY_USERS = 20;

export const options = {
  vus: JOURNEY_USERS,
  duration: '2m',
  setupTimeout: '120s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000'],
    checks: ['rate>0.99'],
  },
};

export function setup() {
  const tokens = [];
  for (let i = 1; i <= JOURNEY_USERS; i++) tokens.push(login(i));
  return { tokens };
}

export default function (data) {
  const params = auth(data.tokens[__VU - 1]);

  // 1. Browse the rooms
  check(http.get(`${BASE}/api/rooms`), { 'journey: rooms listed': (r) => r.status === 200 });
  const room = randInt(1, ROOMS);
  check(http.get(`${BASE}/api/rooms/${room}/bookings`), {
    'journey: calendar loaded': (r) => r.status === 200,
  });

  // 2. Book far in the future (free dates), then check the booking list
  const start = randInt(500, 3000);
  const book = http.post(
    `${BASE}/api/bookings`,
    JSON.stringify({ room, start_date: isoDate(start), end_date: isoDate(start + randInt(0, 2)) }),
    params,
  );
  const booked = check(book, { 'journey: booking created (201)': (r) => r.status === 201 });

  check(http.get(`${BASE}/api/bookings`, params), {
    'journey: own bookings listed': (r) => r.status === 200,
  });

  // 3. Cancel it, so the database doesn't fill up
  if (booked) {
    const cancel = http.del(`${BASE}/api/bookings/${book.json('id')}`, null, params);
    check(cancel, { 'journey: booking cancelled (204)': (r) => r.status === 204 });
  }

  sleep(1);
}
