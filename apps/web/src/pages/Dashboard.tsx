import { fr } from 'date-fns/locale';
import {
  CalendarDays,
  CalendarX2,
  CheckCircle2,
  List,
  Loader2,
  RotateCcw,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/api';
import CapacityRange, {
  isCapacityFiltered,
  matchesCapacity,
  NO_CAPACITY_FILTER,
  type CapacityFilter,
} from '@/components/CapacityRange';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { BIG_CALENDAR, useMonthsToShow } from '@/lib/calendar';
import { formatDate, formatDays, formatRange, formatShort, toIso } from '@/lib/dates';
import {
  DEFAULT_SORT,
  SORTS,
  toItem,
  type Booking,
  type Item,
  type SortKey,
  type Status,
} from '@/lib/bookings';

type StatusFilter = 'all' | Status;

const STATUS: Record<Status, { label: string; className: string }> = {
  upcoming: { label: 'Upcoming', className: 'bg-emerald-100 text-emerald-800' },
  ongoing: { label: 'In progress', className: 'bg-amber-100 text-amber-800' },
  past: { label: 'Past', className: 'bg-muted text-muted-foreground' },
};

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'ongoing', label: 'In progress' },
  { key: 'past', label: 'Past' },
];

// Native <select> styled to match the shadcn inputs
const selectClass =
  'h-9 rounded-full border border-input bg-background px-4 text-sm shadow-xs outline-none ' +
  'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50';

function BookingRow({ item, onCancel }: { item: Item; onCancel: (b: Item) => void }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/rooms/${item.room}`}
            className="font-serif text-xl font-semibold hover:text-primary"
          >
            {item.room_name}
          </Link>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[item.status].className}`}
          >
            {STATUS[item.status].label}
          </span>
        </div>
        <p className="text-sm">{formatRange(item.from, item.to, formatShort)}</p>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {formatDays(item.days)} · <User className="size-3.5" /> {item.room_capacity}
        </p>
        <p className="text-xs text-muted-foreground">Booked on {formatShort(item.placed)}</p>
      </div>

      {/* Only upcoming bookings can be cancelled */}
      {item.status === 'upcoming' && (
        <Button variant="outline" onClick={() => onCancel(item)}>
          Cancel booking
        </Button>
      )}
    </div>
  );
}

export default function Dashboard() {
  const months = useMonthsToShow();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [selectedDay, setSelectedDay] = useState<Date | undefined>();
  const [notice, setNotice] = useState<string | null>(null);

  // List filters and sort
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [capacity, setCapacity] = useState<CapacityFilter>(NO_CAPACITY_FILTER);
  const [sort, setSort] = useState<SortKey>(DEFAULT_SORT);

  const [toCancel, setToCancel] = useState<Item | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    api<Booking[]>('/bookings')
      .then(setBookings)
      .catch((err: Error) => setError(err.message));
  }, []);

  const items: Item[] = useMemo(() => {
    const today = toIso(new Date());
    return (bookings ?? []).map((b) => toItem(b, today));
  }, [bookings]);

  // Slider ends = smallest and largest room capacity in the user's history
  const bounds = useMemo(() => {
    const caps = items.map((i) => i.room_capacity);
    return caps.length ? { lo: Math.min(...caps), hi: Math.max(...caps) } : { lo: 1, hi: 1 };
  }, [items]);

  const capacityMatched = useMemo(
    () => items.filter((i) => matchesCapacity(i.room_capacity, capacity)),
    [items, capacity],
  );

  // Pill counts follow the capacity filter, so they match what the list would show
  const count = (f: StatusFilter) =>
    f === 'all' ? capacityMatched.length : capacityMatched.filter((i) => i.status === f).length;

  // Only offer statuses that exist in the user's history
  const hasStatus = (f: StatusFilter) => f === 'all' || items.some((i) => i.status === f);
  // If the selected status disappears (e.g. you cancelled your last upcoming booking), fall back to "All"
  const activeStatus: StatusFilter = hasStatus(statusFilter) ? statusFilter : 'all';

  const shown = useMemo(
    () =>
      capacityMatched
        .filter((i) => activeStatus === 'all' || i.status === activeStatus)
        .sort(SORTS[sort].compare),
    [capacityMatched, activeStatus, sort],
  );

  const isModified =
    activeStatus !== 'all' || isCapacityFiltered(capacity) || sort !== DEFAULT_SORT;

  const reset = () => {
    setStatusFilter('all');
    setCapacity(NO_CAPACITY_FILTER);
    setSort(DEFAULT_SORT);
  };

  // Calendar view data (always the full history)
  const spans = (s: Status) =>
    items.filter((i) => i.status === s).map(({ from, to }) => ({ from, to }));
  const onSelectedDay = selectedDay
    ? items.filter((i) => i.from <= selectedDay && selectedDay <= i.to)
    : [];
  const nextStay = items
    .filter((i) => i.status !== 'past')
    .sort((a, b) => a.from.getTime() - b.from.getTime())[0];

  const openCancel = (item: Item) => {
    setCancelError(null);
    setToCancel(item);
  };

  const cancel = async () => {
    if (!toCancel) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await api(`/bookings/${toCancel.id}`, { method: 'DELETE' });
      setBookings((bs) => (bs ?? []).filter((b) => b.id !== toCancel.id));
      setNotice(`Your booking for ${toCancel.room_name} has been cancelled.`);
      setToCancel(null);
    } catch (err) {
      setCancelError((err as Error).message);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-5xl font-semibold">My bookings</h1>
          <p className="mt-2 text-lg text-muted-foreground">
            Your full booking history, past and upcoming.
          </p>
        </div>

        {items.length > 0 && (
          <div className="inline-flex gap-1 rounded-full border bg-card p-1">
            {(['list', 'calendar'] as const).map((v) => (
              <Button
                key={v}
                size="sm"
                variant={view === v ? 'default' : 'ghost'}
                aria-pressed={view === v}
                onClick={() => setView(v)}
              >
                {v === 'list' ? <List className="size-4" /> : <CalendarDays className="size-4" />}
                {v === 'list' ? 'List' : 'Calendar'}
              </Button>
            ))}
          </div>
        )}
      </div>

      {notice && (
        <Alert>
          <CheckCircle2 className="size-4" />
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertDescription>We couldn’t load your bookings. ({error})</AlertDescription>
        </Alert>
      )}

      {!error && bookings === null && (
        <div className="flex flex-col gap-4">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      )}

      {bookings && items.length === 0 && (
        <div className="flex flex-col items-center gap-4 rounded-3xl border bg-card py-16 text-center">
          <div className="flex size-16 items-center justify-center rounded-full bg-accent text-primary">
            <CalendarX2 className="size-8" />
          </div>
          <h2 className="font-serif text-2xl font-semibold">No bookings yet</h2>
          <p className="max-w-sm text-muted-foreground">
            When you book a room, it will appear here so you can keep track of your stays.
          </p>
          <Link to="/book" className={buttonVariants()}>
            Book a stay
          </Link>
        </div>
      )}

      {/* List view: full history with filters and sort */}
      {items.length > 0 && view === 'list' && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-5 rounded-3xl border bg-card p-5">
            <div className="flex flex-wrap gap-2">
              {STATUS_FILTERS.filter((f) => hasStatus(f.key)).map((f) => (
                <Button
                  key={f.key}
                  size="sm"
                  variant={activeStatus === f.key ? 'default' : 'outline'}
                  aria-pressed={activeStatus === f.key}
                  onClick={() => setStatusFilter(f.key)}
                >
                  {f.label}
                  <span className="opacity-70">{count(f.key)}</span>
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
              <CapacityRange bounds={bounds} value={capacity} onChange={setCapacity} />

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
                {shown.length} of {items.length} {items.length === 1 ? 'booking' : 'bookings'}
              </p>
            </div>
          </div>

          <p className="text-sm text-muted-foreground">
            You can cancel a booking up to the day before it starts.
          </p>

          {shown.length > 0 ? (
            <div className="flex flex-col gap-4">
              {shown.map((i) => (
                <BookingRow key={i.id} item={i} onCancel={openCancel} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <p className="text-muted-foreground">No bookings match these filters.</p>
              <Button variant="outline" onClick={reset}>
                Clear filters
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Calendar view */}
      {items.length > 0 && view === 'calendar' && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-5 rounded-3xl border bg-card p-4 shadow-sm md:p-10">
            <Calendar
              mode="single"
              locale={fr}
              numberOfMonths={months}
              className={BIG_CALENDAR}
              defaultMonth={nextStay?.from ?? new Date()}
              selected={selectedDay}
              onSelect={setSelectedDay}
              modifiers={{
                upcoming: spans('upcoming'),
                ongoing: spans('ongoing'),
                past: spans('past'),
              }}
              modifiersClassNames={{
                upcoming:
                  'rounded-md bg-emerald-100 [&>button]:font-bold [&>button]:text-emerald-800',
                ongoing: 'rounded-md bg-amber-100 [&>button]:font-bold [&>button]:text-amber-800',
                past: 'rounded-md bg-muted [&>button]:text-muted-foreground',
              }}
            />
            <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
              {(Object.keys(STATUS) as Status[]).map((s) => (
                <span key={s} className="flex items-center gap-2">
                  <span className={`size-4 rounded ${STATUS[s].className.split(' ')[0]}`} />
                  {STATUS[s].label}
                </span>
              ))}
            </div>
          </div>

          {selectedDay && (
            <section className="flex flex-col gap-4">
              <h2 className="font-serif text-2xl font-semibold first-letter:uppercase">
                {formatDate(selectedDay)}
              </h2>
              {onSelectedDay.length > 0 ? (
                onSelectedDay.map((i) => <BookingRow key={i.id} item={i} onCancel={openCancel} />)
              ) : (
                <p className="text-muted-foreground">No booking on this day.</p>
              )}
            </section>
          )}
          {!selectedDay && (
            <p className="text-center text-muted-foreground">
              Click a highlighted day to see its booking.
            </p>
          )}
        </div>
      )}

      {/* Cancel confirmation */}
      <Dialog open={!!toCancel} onOpenChange={(o) => !o && !cancelling && setToCancel(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">Cancel this booking?</DialogTitle>
            <DialogDescription>This frees the room for other guests.</DialogDescription>
          </DialogHeader>

          {toCancel && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-2xl bg-muted p-4 text-sm">
              <dt className="text-muted-foreground">Room</dt>
              <dd className="font-semibold">{toCancel.room_name}</dd>
              <dt className="text-muted-foreground">Dates</dt>
              <dd className="font-semibold">{formatRange(toCancel.from, toCancel.to)}</dd>
            </dl>
          )}

          {cancelError && (
            <Alert variant="destructive">
              <AlertDescription>{cancelError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setToCancel(null)} disabled={cancelling}>
              Keep booking
            </Button>
            <Button variant="destructive" onClick={cancel} disabled={cancelling}>
              {cancelling && <Loader2 className="size-4 animate-spin" />}
              {cancelling ? 'Cancelling…' : 'Cancel booking'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
