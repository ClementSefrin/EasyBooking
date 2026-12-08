import { describe, expect, it } from 'vitest';
import { SORTS, type Room } from '@/lib/rooms';

const rooms: Room[] = [
  { id: 1, name: 'Suite Port', capacity: 3 },
  { id: 2, name: 'Chambre Jardin', capacity: 2 },
  { id: 3, name: 'Suite Érable', capacity: 4 },
  { id: 4, name: 'Chambre Cour', capacity: 2 },
  { id: 5, name: 'Grande Suite', capacity: 6 },
];

const order = (key: keyof typeof SORTS) => [...rooms].sort(SORTS[key].compare).map((r) => r.id);

describe('Room sorting', () => {
  it('UT-14 sorts rooms by capacity and by name using French collation', () => {
    expect(order('default')).toEqual([1, 2, 3, 4, 5]);
    expect(order('capacity-asc')).toEqual([4, 2, 1, 3, 5]); // equal capacity: by name
    expect(order('capacity-desc')).toEqual([5, 3, 1, 4, 2]);
    // "Érable" sorts as "E", before "Port"
    expect(order('name')).toEqual([4, 2, 5, 3, 1]);
  });
});
