import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { dayCount, formatDate, formatDays, formatRange, toIso } from '@/lib/dates';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomName: string;
  capacity: number;
  start: Date;
  end: Date;
  onConfirm: () => Promise<void>; // throw to show an error inside the dialog
};

export default function ConfirmBookingDialog({
  open,
  onOpenChange,
  roomName,
  capacity,
  start,
  end,
  onConfirm,
}: Props) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const single = toIso(start) === toIso(end);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const confirm = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !submitting && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">Confirm your booking</DialogTitle>
          <DialogDescription>Please check the details below.</DialogDescription>
        </DialogHeader>

        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-2xl bg-muted p-4 text-sm">
          <dt className="text-muted-foreground">Room</dt>
          <dd className="font-semibold">{roomName}</dd>

          <dt className="text-muted-foreground">Capacity</dt>
          <dd className="font-semibold">
            {capacity} {capacity === 1 ? 'guest' : 'guests'}
          </dd>

          <dt className="text-muted-foreground">{single ? 'Date' : 'Dates'}</dt>
          <dd className="font-semibold">
            {formatRange(start, end, formatDate)}
            {!single && (
              <span className="block text-xs font-normal text-muted-foreground">
                {formatDays(dayCount(start, end))}
              </span>
            )}
          </dd>
        </dl>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={submitting}>
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting ? 'Booking…' : 'Confirm'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
