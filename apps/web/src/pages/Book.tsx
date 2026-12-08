import { CalendarCheck, Check, CheckCircle2, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { Link } from 'react-router-dom';
import { api } from '@/api';
import { useAuth } from '@/AuthContext';
import BookingCalendar from '@/components/BookingCalendar';
import ConfirmBookingDialog from '@/components/ConfirmBookingDialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { dayCount, formatDays, formatRange, toIso } from '@/lib/dates';

type Room = { id: number; name: string; capacity: number };

export default function Book() {
  const { user } = useAuth();

  const [range, setRange] = useState<DateRange | undefined>();
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  const start = range?.from;
  const end = range?.to ?? range?.from;
  const startIso = start ? toIso(start) : null;
  const endIso = end ? toIso(end) : null;

  // Load the rooms free for the chosen dates
  useEffect(() => {
    setRooms(null);
    if (!startIso || !endIso) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    api<Room[]>(`/rooms/available?start=${startIso}&end=${endIso}`)
      .then((r) => !cancelled && setRooms(r))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [startIso, endIso, refreshKey]);

  // Drop the selection if the room stopped being available (e.g. someone booked it first)
  useEffect(() => {
    if (!confirmOpen && selectedRoom && rooms && !rooms.some((r) => r.id === selectedRoom.id)) {
      setSelectedRoom(null);
    }
  }, [rooms, confirmOpen, selectedRoom]);

  const onRangeChange = (r: DateRange | undefined) => {
    setRange(r);
    setSelectedRoom(null);
    setSuccess(null);
  };

  const book = async () => {
    if (!selectedRoom || !start || !end) return;
    try {
      await api('/bookings', {
        method: 'POST',
        body: { room: selectedRoom.id, start_date: toIso(start), end_date: toIso(end) },
      });
    } catch (err) {
      setRefreshKey((k) => k + 1); // the list may be out of date
      throw err;
    }
    setSuccess(`${selectedRoom.name} is booked for ${formatRange(start, end)}. See you soon!`);
    setSelectedRoom(null);
    setRange(undefined);
  };

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-serif text-5xl font-semibold">Book a stay</h1>
        <p className="mt-2 text-lg text-muted-foreground">
          Pick your dates, see what’s free, and choose your room.
        </p>
      </div>

      {success && (
        <Alert>
          <CheckCircle2 className="size-4" />
          <AlertDescription>
            {success}{' '}
            <Link
              to="/dashboard"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              View my bookings
            </Link>
          </AlertDescription>
        </Alert>
      )}

      <BookingCalendar range={range} onRangeChange={onRangeChange} />

      {start && end && (
        <section className="flex flex-col gap-4">
          <div>
            <h2 className="font-serif text-2xl font-semibold">Available rooms</h2>
            <p className="text-muted-foreground">
              {formatRange(start, end)}
              {toIso(start) !== toIso(end) && ` · ${formatDays(dayCount(start, end))}`}
            </p>
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>We couldn’t check availability. ({error})</AlertDescription>
            </Alert>
          )}

          {loading && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
          )}

          {rooms?.length === 0 && (
            <p className="rounded-2xl bg-muted p-6 text-center text-muted-foreground">
              No rooms are free on these dates. Try shifting them a little.
            </p>
          )}

          {rooms && rooms.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rooms.map((room) => {
                const selected = selectedRoom?.id === room.id;
                return (
                  <button
                    key={room.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedRoom(room)}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-5 text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
                      selected ? 'border-primary bg-accent ring-2 ring-primary' : 'bg-card'
                    }`}
                  >
                    <div className="flex flex-col gap-2">
                      <span className="font-serif text-xl font-semibold">{room.name}</span>
                      <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
                        <User className="size-3.5" />
                        {room.capacity}
                      </span>
                    </div>
                    {selected && <Check className="size-6 text-primary" />}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {selectedRoom && start && end && (
        <>
          <div className="flex flex-col items-center justify-between gap-4 rounded-3xl bg-accent p-6 sm:flex-row">
            <div className="text-center sm:text-left">
              <p className="font-serif text-xl font-semibold">{selectedRoom.name}</p>
              <p className="text-sm text-muted-foreground">{formatRange(start, end)}</p>
            </div>
            {user ? (
              <Button size="lg" onClick={() => setConfirmOpen(true)}>
                <CalendarCheck className="size-4" />
                Book
              </Button>
            ) : (
              <Link to="/login" className={buttonVariants({ size: 'lg' })}>
                Log in to book
              </Link>
            )}
          </div>

          <ConfirmBookingDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            roomName={selectedRoom.name}
            capacity={selectedRoom.capacity}
            start={start}
            end={end}
            onConfirm={book}
          />
        </>
      )}
    </div>
  );
}
