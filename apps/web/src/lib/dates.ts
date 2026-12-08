export type Span = { from: Date; to: Date };

// Dates travel as 'YYYY-MM-DD'. Built from local parts, so there are no timezone shifts.
export const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const fromIso = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const long = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const short = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

export const formatDate = (d: Date) => long.format(d); // vendredi 11 décembre 2026
export const formatShort = (d: Date) => short.format(d); // 11 déc. 2026

export const formatRange = (from: Date, to: Date, f: (d: Date) => string = formatDate) =>
  toIso(from) === toIso(to) ? f(from) : `${f(from)} → ${f(to)}`;

export const dayCount = (a: Date, b: Date) =>
  Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
export const formatDays = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
