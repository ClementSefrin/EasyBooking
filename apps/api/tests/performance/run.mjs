import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const evidence = path.resolve(here, '../../../../docs/testing/evidence/performance');

// Usage: npm run perf -w @mono/api -- pf01        (an optional label goes after a colon: pf10:pool2)
const [id, label] = (process.argv[2] ?? '').split(':');
const script = id && readdirSync(path.join(here, 'k6')).find((f) => f.startsWith(`${id}-`));
if (!script) {
  console.error(
    'Usage: npm run perf -w @mono/api -- pf01   (pf01 to pf11, optional label: pf10:pool2)',
  );
  process.exit(1);
}

mkdirSync(evidence, { recursive: true });
const name = label ? `${id}-${label}` : id;

const result = spawnSync(
  'k6',
  [
    'run',
    `--summary-export=${path.join(evidence, `${name}-summary.json`)}`,
    path.join(here, 'k6', script),
  ],
  {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      K6_WEB_DASHBOARD: 'true',
      K6_WEB_DASHBOARD_EXPORT: path.join(evidence, `${name}.html`),
    },
  },
);
process.exit(result.status ?? 1);
