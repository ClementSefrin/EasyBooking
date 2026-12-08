import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-accent text-primary">
        <Compass className="size-8" />
      </div>
      <h1 className="text-3xl font-semibold">Oops, we couldn’t find that page</h1>
      <p className="max-w-md text-muted-foreground">
        It may have moved, or the link might be mistyped. Let’s get you back on track.
      </p>
      <Link to="/rooms" className={buttonVariants()}>
        Browse our rooms
      </Link>
    </div>
  );
}
