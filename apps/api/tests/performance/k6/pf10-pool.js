import http from 'k6/http';
import { check } from 'k6';
import { BASE, isoDate, randInt } from './lib.js';

export const options = {
  vus: 50,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<3000'],
    checks: ['rate>0.99'],
  },
};

// 50 concurrent database-heavy requests, no pause: more queries than a small pool can run at once
export default function () {
  const start = randInt(0, 120);
  const res = http.get(
    `${BASE}/api/rooms/available?start=${isoDate(start)}&end=${isoDate(start + 6)}`,
  );
  check(res, { 'status is 200': (r) => r.status === 200 });
}
