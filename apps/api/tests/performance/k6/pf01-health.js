import http from 'k6/http';
import { check } from 'k6';
import { BASE } from './lib.js';

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<100'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  const res = http.get(`${BASE}/api/health`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'body says ok': (r) => r.json('status') === 'ok',
  });
}
