import { dayCount, fromIso } from '@/lib/dates';

export type Booking = {
  id: number;
  room: number;
  room_name: string;
  room_capacity: number;
  start_date: string;
  end_date: string;
  created_at: string;
};
export type Status = 'upcoming' | 'ongoing' | 'past';
export type Item = Booking & { status: Status; from: Date; to: Date; placed: Date; days: number };

// `today` is 'YYYY-MM-DD'
export function getStatus(b: Pick<Booking, 'start_date' | 'end_date'>, today: string): Status {
  if (b.start_date > today) return 'upcoming';
  return b.end_date >= today ? 'ongoing' : 'past';
}

export function toItem(b: Booking, today: string): Item {
  const from = fromIso(b.start_date);
  const to = fromIso(b.end_date);
  return {
    ...b,
    from,
    to,
    placed: new Date(b.created_at),
    days: dayCount(from, to),
    status: getStatus(b, today),
  };
}

export type SortKey =
  | 'placed-desc'
  | 'placed-asc'
  | 'start-asc'
  | 'start-desc'
  | 'length-desc'
  | 'length-asc'
  | 'capacity-asc'
  | 'capacity-desc';

export const DEFAULT_SORT: SortKey = 'placed-desc';

// Ties always fall back to "most recently placed first"
const tie = (a: Item, b: Item) => b.placed.getTime() - a.placed.getTime() || b.id - a.id;

export const SORTS: Record<SortKey, { label: string; compare: (a: Item, b: Item) => number }> = {
  'placed-desc': {
    label: 'Date placed: newest first',
    compare: (a, b) => b.placed.getTime() - a.placed.getTime() || b.id - a.id,
  },
  'placed-asc': {
    label: 'Date placed: oldest first',
    compare: (a, b) => a.placed.getTime() - b.placed.getTime() || a.id - b.id,
  },
  'start-asc': {
    label: 'Start date: soonest first',
    compare: (a, b) => a.from.getTime() - b.from.getTime() || tie(a, b),
  },
  'start-desc': {
    label: 'Start date: latest first',
    compare: (a, b) => b.from.getTime() - a.from.getTime() || tie(a, b),
  },
  'length-desc': {
    label: 'Length: longest first',
    compare: (a, b) => b.days - a.days || tie(a, b),
  },
  'length-asc': {
    label: 'Length: shortest first',
    compare: (a, b) => a.days - b.days || tie(a, b),
  },
  'capacity-asc': {
    label: 'Capacity: low to high',
    compare: (a, b) => a.room_capacity - b.room_capacity || tie(a, b),
  },
  'capacity-desc': {
    label: 'Capacity: high to low',
    compare: (a, b) => b.room_capacity - a.room_capacity || tie(a, b),
  },
};
