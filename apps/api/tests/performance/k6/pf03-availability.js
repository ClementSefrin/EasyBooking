import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE, isoDate, randInt } from './lib.js';

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  // Random 1 to 5 day windows, partly inside the busy period (days 0 to 88), partly after it
  const start = randInt(0, 150);
  const res = http.get(
    `${BASE}/api/rooms/available?start=${isoDate(start)}&end=${isoDate(start + randInt(0, 4))}`,
  );
  check(res, {
    'status is 200': (r) => r.status === 200,
    'body is a list': (r) => Array.isArray(JSON.parse(r.body)),
  });
  sleep(0.2);
}
