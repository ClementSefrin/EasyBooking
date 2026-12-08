import { browse } from './lib.js';

export const options = {
  vus: 10,
  duration: __ENV.SOAK_DURATION || '2m', // use SOAK_DURATION=2m for a quick rehearsal
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  browse(1);
}
