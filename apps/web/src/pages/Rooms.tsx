import { Home, RotateCcw, User, UserGroup, Users, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/api';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Link } from 'react-router-dom';
import CapacityRange, {
  isCapacityFiltered,
  matchesCapacity,
  NO_CAPACITY_FILTER,
  type CapacityFilter,
} from '@/components/CapacityRange';
import { SORTS, type Room, type SortKey } from '@/lib/rooms';

// Soft banner colours, cycled by room id so each card feels distinct
const PALETTES = [
  'from-amber-100 to-orange-200 text-orange-700',
  'from-rose-100 to-pink-200 text-rose-700',
  'from-emerald-100 to-teal-200 text-teal-700',
  'from-sky-100 to-indigo-200 text-indigo-700',
  'from-yellow-100 to-lime-200 text-lime-700',
];

// ---- Filters: add a new filter by adding a field here, in DEFAULT_FILTERS, and in matches() ----
// null = no limit on that side

function describe(capacity: number): { Icon: LucideIcon } {
  if (capacity <= 1) return { Icon: User };
  if (capacity === 2) return { Icon: Users };
  if (capacity <= 4) return { Icon: UserGroup };
  return { Icon: Home };
}

function RoomCard({ room }: { room: Room }) {
  const { Icon } = describe(room.capacity);
  const palette = PALETTES[room.id % PALETTES.length];

  return (
    <Link
      to={`/rooms/${room.id}`}
      className="block rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <Card className="gap-0 overflow-hidden py-0 transition duration-200 hover:-translate-y-1 hover:shadow-lg">
        <div className={`flex h-32 items-center justify-center bg-linear-to-br ${palette}`}>
          <Icon className="size-12 opacity-80" strokeWidth={1.5} />
        </div>
        <div className="flex flex-col gap-2 p-5">
          <h2 className="font-serif text-xl font-semibold">{room.name}</h2>
          <span className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
            <User className="size-3.5" />
            {room.capacity}
          </span>
        </div>
      </Card>
    </Link>
  );
}

function RoomSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="h-32 animate-pulse bg-muted" />
      <div className="flex flex-col gap-3 p-5">
        <div className="h-5 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-4 w-full animate-pulse rounded bg-muted" />
        <div className="h-6 w-28 animate-pulse rounded-full bg-muted" />
      </div>
    </div>
  );
}

// Native <select> styled to match the shadcn inputs (no extra component to install)
const selectClass =
  'h-9 rounded-full border border-input bg-background px-4 text-sm shadow-xs outline-none ' +
  'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50';

export default function Rooms() {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>('default');
  const [filters, setFilters] = useState<CapacityFilter>(NO_CAPACITY_FILTER);

  useEffect(() => {
    api<Room[]>('/rooms')
      .then(setRooms)
      .catch((err: Error) => setError(err.message));
  }, []);

  // Slider ends = smallest and largest capacity in the data
  const bounds = useMemo(() => {
    const caps = (rooms ?? []).map((r) => r.capacity);
    return caps.length ? { lo: Math.min(...caps), hi: Math.max(...caps) } : { lo: 1, hi: 1 };
  }, [rooms]);

  const visible = useMemo(
    () =>
      (rooms ?? []).filter((r) => matchesCapacity(r.capacity, filters)).sort(SORTS[sort].compare),
    [rooms, filters, sort],
  );

  const isModified = sort !== 'default' || isCapacityFiltered(filters);

  const reset = () => {
    setSort('default');
    setFilters(NO_CAPACITY_FILTER);
  };

  return (
    <div className="flex flex-col gap-8">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>
            We couldn’t load the rooms just now. Please try again in a moment. ({error})
          </AlertDescription>
        </Alert>
      )}

      {!error && rooms === null && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <RoomSkeleton key={i} />
          ))}
        </div>
      )}

      {rooms?.length === 0 && (
        <p className="text-center text-muted-foreground">
          Our rooms are being prepared. Please check back soon!
        </p>
      )}

      {rooms && rooms.length > 0 && (
        <>
          {/* Toolbar */}
          <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
            <CapacityRange bounds={bounds} value={filters} onChange={setFilters} />

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sort">Sort by</Label>
              <select
                id="sort"
                className={selectClass}
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
              >
                {(Object.keys(SORTS) as SortKey[]).map((key) => (
                  <option key={key} value={key}>
                    {SORTS[key].label}
                  </option>
                ))}
              </select>
            </div>

            {isModified && (
              <Button variant="ghost" onClick={reset}>
                <RotateCcw className="size-4" />
                Reset
              </Button>
            )}

            <p className="ml-auto text-sm text-muted-foreground" aria-live="polite">
              {visible.length} {visible.length === 1 ? 'room' : 'rooms'}
            </p>
          </div>

          {/* Results */}
          {visible.length > 0 ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((room) => (
                <RoomCard key={room.id} room={room} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <p className="text-muted-foreground">No rooms match these filters.</p>
              <Button variant="outline" onClick={reset}>
                Clear filters
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
