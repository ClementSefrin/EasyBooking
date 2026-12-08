import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';

// null = no limit on that side
export type CapacityFilter = { min: number | null; max: number | null };

export const NO_CAPACITY_FILTER: CapacityFilter = { min: null, max: null };

export const isCapacityFiltered = (f: CapacityFilter) => f.min !== null || f.max !== null;

export const matchesCapacity = (capacity: number, f: CapacityFilter) =>
  (f.min === null || capacity >= f.min) && (f.max === null || capacity <= f.max);

export function describeCapacity({ min, max }: CapacityFilter) {
  if (min === null && max === null) return 'Any';
  if (max === null) return `${min} or more`;
  if (min === null) return `Up to ${max}`;
  if (min === max) return `${min}`;
  return `${min} to ${max}`;
}

type Props = {
  bounds: { lo: number; hi: number }; // smallest and largest capacity in the data
  value: CapacityFilter;
  onChange: (value: CapacityFilter) => void;
};

export default function CapacityRange({ bounds, value, onChange }: Props) {
  // Nothing to filter when every room has the same capacity
  if (bounds.lo === bounds.hi) return null;

  const clamp = (n: number) => Math.min(Math.max(n, bounds.lo), bounds.hi);

  const onValueChange = (v: number | readonly number[]) => {
    if (typeof v === 'number') return;
    const [min, max] = v;
    // A handle resting on its end of the track means "no limit" on that side
    onChange({
      min: min <= bounds.lo ? null : min,
      max: max >= bounds.hi ? null : max,
    });
  };

  return (
    <div className="flex w-64 flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <Label>Capacity</Label>
        <span className="text-sm font-semibold text-primary">{describeCapacity(value)}</span>
      </div>
      <Slider
        min={bounds.lo}
        max={bounds.hi}
        step={1}
        value={[clamp(value.min ?? bounds.lo), clamp(value.max ?? bounds.hi)]}
        onValueChange={onValueChange}
        aria-label="Capacity range"
      />
      <div className="-mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{bounds.lo}</span>
        <span>{bounds.hi}</span>
      </div>
    </div>
  );
}
