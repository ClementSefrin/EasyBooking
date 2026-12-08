import { browse } from './lib.js';

export const options = {
  stages: [
    { duration: '20s', target: 10 },
    { duration: '10s', target: 200 }, // the spike
    { duration: '30s', target: 200 },
    { duration: '10s', target: 10 },
    { duration: '30s', target: 10 }, // recovery
  ],
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<3000'],
  },
};

export default function () {
  browse(0.5);
}
