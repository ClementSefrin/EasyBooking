import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE, ROOMS } from './lib.js';

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<300'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  const res = http.get(`${BASE}/api/rooms`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'returns every seeded room': (r) => JSON.parse(r.body).length === ROOMS,
  });
  sleep(0.2);
}
