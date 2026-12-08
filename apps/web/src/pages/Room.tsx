import { ArrowLeft, CalendarCheck, CheckCircle2, User } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError } from '@/api';
import { useAuth } from '@/AuthContext';
import BookingCalendar from '@/components/BookingCalendar';
import ConfirmBookingDialog from '@/components/ConfirmBookingDialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { dayCount, formatDays, formatRange, fromIso, toIso, type Span } from '@/lib/dates';

type RoomData = { id: number; name: string; capacity: number };

export default function Room() {
  const { id } = useParams();
  const { user } = useAuth();

  const [room, setRoom] = useState<RoomData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [booked, setBooked] = useState<Span[]>([]);
  const [range, setRange] = useState<DateRange | undefined>();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setRoom(null);
    setLoadError(null);
    api<RoomData>(`/rooms/${id}`)
      .then(setRoom)
      .catch((err: Error) =>
        setLoadError(err instanceof ApiError && err.status === 404 ? 'not-found' : err.message),
      );
  }, [id]);

  const loadBooked = useCallback(
    () =>
      api<{ start_date: string; end_date: string }[]>(`/rooms/${id}/bookings`).then((rows) =>
        setBooked(rows.map((r) => ({ from: fromIso(r.start_date), to: fromIso(r.end_date) }))),
      ),
    [id],
  );

  useEffect(() => {
    loadBooked().catch(() => {});
  }, [loadBooked]);

  const start = range?.from;
  const end = range?.to ?? range?.from;

  const book = async () => {
    if (!room || !start || !end) return;
    await api('/bookings', {
      method: 'POST',
      body: { room: room.id, start_date: toIso(start), end_date: toIso(end) },
    });
    setSuccess(`You’re booked: ${formatRange(start, end)}. We look forward to welcoming you!`);
    setRange(undefined);
    await loadBooked().catch(() => {});
  };

  if (loadError === 'not-found') {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <h1 className="text-3xl font-semibold">We couldn’t find that room</h1>
        <Link to="/rooms" className={buttonVariants()}>
          Back to all rooms
        </Link>
      </div>
    );
  }
  if (loadError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>We couldn’t load this room. ({loadError})</AlertDescription>
      </Alert>
    );
  }
  if (!room) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-10 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-6 w-28 animate-pulse rounded-full bg-muted" />
        <div className="h-112 animate-pulse rounded-3xl bg-muted" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <Link
        to="/rooms"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        All rooms
      </Link>

      <div className="flex flex-col gap-3">
        <h1 className="font-serif text-5xl font-semibold">{room.name}</h1>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-secondary px-4 py-1.5 font-semibold text-secondary-foreground">
          <User className="size-4" />
          {room.capacity}
        </span>
      </div>

      {success && (
        <Alert>
          <CheckCircle2 className="size-4" />
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <BookingCalendar
        range={range}
        onRangeChange={(r) => {
          setSuccess(null);
          setRange(r);
        }}
        booked={booked}
      />

      {start && end && (
        <div className="flex flex-col items-center justify-between gap-4 rounded-3xl bg-accent p-6 sm:flex-row">
          <div className="text-center sm:text-left">
            <p className="font-serif text-xl font-semibold">{formatRange(start, end)}</p>
            {toIso(start) !== toIso(end) && (
              <p className="text-sm text-muted-foreground">{formatDays(dayCount(start, end))}</p>
            )}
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
      )}

      {start && end && (
        <ConfirmBookingDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          roomName={room.name}
          capacity={room.capacity}
          start={start}
          end={end}
          onConfirm={book}
        />
      )}
    </div>
  );
}
