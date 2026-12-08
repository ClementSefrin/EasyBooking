import http from 'k6/http';
import { BASE, browse } from './lib.js';

export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '30s', target: 100 },
    { duration: '30s', target: 200 },
    { duration: '30s', target: 300 },
    { duration: '30s', target: 400 },
    { duration: '30s', target: 500 },
  ],
  thresholds: {
    http_req_failed: [{ threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '10s' }],
    http_req_duration: [{ threshold: 'p(95)<5000', abortOnFail: true, delayAbortEval: '10s' }],
  },
};

export default function () {
  browse(0.5);
}

// Recovery check: after the storm, does the API still answer?
export function teardown() {
  const res = http.get(`${BASE}/api/health`);
  console.log(`Health after the stress test: HTTP ${res.status}`);
}
