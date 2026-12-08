export type Room = { id: number; name: string; capacity: number };

export type SortKey = 'default' | 'capacity-asc' | 'capacity-desc' | 'name';

const byName = (a: Room, b: Room) => a.name.localeCompare(b.name, 'fr');

export const SORTS: Record<SortKey, { label: string; compare: (a: Room, b: Room) => number }> = {
  default: { label: 'Recommended', compare: (a, b) => a.id - b.id },
  'capacity-asc': {
    label: 'Capacity: low to high',
    compare: (a, b) => a.capacity - b.capacity || byName(a, b),
  },
  'capacity-desc': {
    label: 'Capacity: high to low',
    compare: (a, b) => b.capacity - a.capacity || byName(a, b),
  },
  name: { label: 'Name: A to Z', compare: byName },
};
