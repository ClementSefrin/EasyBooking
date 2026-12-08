import http from 'k6/http';
import { Counter } from 'k6/metrics';
import { BASE, ROOMS, auth, isoDate, login, randInt } from './lib.js';

const RACERS = 50;
const created = new Counter('bookings_created');
const rejected = new Counter('bookings_rejected');
const unexpected = new Counter('bookings_unexpected');

export const options = {
  setupTimeout: '180s',
  scenarios: {
    race: { executor: 'per-vu-iterations', vus: RACERS, iterations: 1, maxDuration: '60s' },
  },
  thresholds: {
    bookings_created: ['count==1'],
    bookings_rejected: [`count==${RACERS - 1}`],
    bookings_unexpected: ['count==0'],
    http_req_duration: ['p(95)<3000'],
  },
};

// Log in 50 different users first, so the race itself is only the booking request
export function setup() {
  const tokens = [];
  for (let i = 1; i <= RACERS; i++) tokens.push(login(i));

  // Dates far beyond the seeded bookings; random so the test can be re-run without reseeding
  const start = randInt(500, 3000);
  const data = { tokens, room: randInt(1, ROOMS), start: isoDate(start), end: isoDate(start + 2) };
  console.log(`Race on room ${data.room}, ${data.start} to ${data.end}`);
  return data;
}

export default function (data) {
  const res = http.post(
    `${BASE}/api/bookings`,
    JSON.stringify({ room: data.room, start_date: data.start, end_date: data.end }),
    auth(data.tokens[__VU - 1]),
  );

  if (res.status === 201) created.add(1);
  else if (res.status === 409) rejected.add(1);
  else unexpected.add(1);
}

export function teardown(data) {
  console.log(
    `Check in the DB: SELECT count(*) FROM bookings WHERE room_id = ${data.room} AND start_date = '${data.start}';  -- expected: 1`,
  );
}
