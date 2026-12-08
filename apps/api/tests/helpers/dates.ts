import { todayIso } from '../../src/lib/schemas.js';

// 'YYYY-MM-DD' for today (Paris time) plus n days. Use negative numbers for the past.
export function daysFromToday(n: number) {
  const d = new Date(`${todayIso()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
