import { fr } from 'date-fns/locale';
import { useMemo, useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Calendar } from '@/components/ui/calendar';
import { BIG_CALENDAR, useMonthsToShow } from '@/lib/calendar';
import { startOfToday, type Span } from '@/lib/dates';

type Props = {
  range: DateRange | undefined;
  onRangeChange: (range: DateRange | undefined) => void;
  booked?: Span[]; // days that can't be picked
};

export default function BookingCalendar({ range, onRangeChange, booked = [] }: Props) {
  const months = useMonthsToShow();
  const today = useMemo(startOfToday, []);
  const [conflict, setConflict] = useState(false);

  const hitsBooked = (from: Date, to: Date) => booked.some((b) => b.from <= to && b.to >= from);

  const onSelect = (next: DateRange | undefined, triggerDate: Date) => {
    setConflict(false);
    // A range can't swallow a booked day: restart from the day just clicked
    if (next?.from && next.to && hitsBooked(next.from, next.to)) {
      setConflict(true);
      onRangeChange({ from: triggerDate ?? next.from });
      return;
    }
    onRangeChange(next);
  };

  return (
    <div className="flex flex-col items-center gap-5 rounded-3xl border bg-card p-4 shadow-sm md:p-10">
      <div className="text-center">
        <h2 className="font-serif text-2xl font-semibold">Choose your dates</h2>
        <p className="text-muted-foreground">Pick one day, or a start and an end date.</p>
      </div>

      <Calendar
        mode="range"
        locale={fr}
        numberOfMonths={months}
        className={BIG_CALENDAR}
        selected={range}
        onSelect={onSelect}
        disabled={[{ before: today }, ...booked]}
        modifiers={{ booked }}
        modifiersClassNames={{
          booked: 'rounded-md bg-rose-100 [&>button]:line-through [&>button]:text-rose-700',
        }}
      />

      {booked.length > 0 && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="size-4 rounded bg-rose-100 ring-1 ring-rose-300" />
          Already booked
        </div>
      )}

      {conflict && (
        <Alert variant="destructive" className="max-w-md">
          <AlertDescription>
            That range includes days that are already booked. Please choose another one.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
