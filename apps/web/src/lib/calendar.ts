import { useEffect, useState } from 'react';

// Overrides shadcn's day-cell size so the calendar fills the page instead of looking like a popover
export const BIG_CALENDAR =
  'w-fit [--cell-size:2.75rem] md:[--cell-size:3.5rem] xl:[--cell-size:4rem]';

const QUERY = '(min-width: 768px)';

export function useMonthsToShow() {
  const [wide, setWide] = useState(() => window.matchMedia(QUERY).matches);

  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const onChange = () => setWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return wide ? 2 : 1;
}
