import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../../docs/testing/evidence/performance',
);

// k6 versions differ slightly in the summary layout, so read both shapes
const read = (metric, key) => metric?.[key] ?? metric?.values?.[key];

const rows = readdirSync(dir)
  .filter((f) => f.endsWith('-summary.json'))
  .sort()
  .map((file) => {
    const { metrics: m } = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
    const duration = m.http_req_duration;
    return {
      test: file.replace('-summary.json', ''),
      requests: read(m.http_reqs, 'count'),
      'req/s': read(m.http_reqs, 'rate')?.toFixed(1),
      'avg (ms)': read(duration, 'avg')?.toFixed(1),
      'p95 (ms)': read(duration, 'p(95)')?.toFixed(1),
      'max (ms)': read(duration, 'max')?.toFixed(0),
      'errors (%)': ((read(m.http_req_failed, 'value') ?? 0) * 100).toFixed(2),
    };
  });

console.table(rows);
