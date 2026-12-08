import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE, PASSWORD, USERS, json, randInt } from './lib.js';

export const options = {
  scenarios: {
    logins: { executor: 'constant-vus', vus: 5, duration: '30s', exec: 'logins' },
    health: { executor: 'constant-vus', vus: 2, duration: '30s', exec: 'health' },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{scenario:logins}': ['p(95)<3000'],
    'http_req_duration{scenario:health}': ['p(95)<1000'],
    checks: ['rate>0.99'],
  },
};

export function logins() {
  const i = randInt(1, USERS);
  const res = http.post(
    `${BASE}/api/auth/login`,
    JSON.stringify({ email: `perf${i}@example.com`, password: PASSWORD }),
    json,
  );
  check(res, {
    'login: status is 200': (r) => r.status === 200,
    'login: returns a token': (r) => !!r.json('token'),
  });
}

export function health() {
  const res = http.get(`${BASE}/api/health`);
  check(res, { 'health: status is 200': (r) => r.status === 200 });
  sleep(0.2);
}
