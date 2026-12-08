import { Hotel } from 'lucide-react';
import type { FormEventHandler, ReactNode } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

type Props = {
  title: string;
  description: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode; // the fields
  footer: ReactNode; // submit button and link
};

export default function AuthShell({ title, description, onSubmit, children, footer }: Props) {
  return (
    <div className="mx-auto w-full max-w-md py-6">
      <Card className="rounded-3xl shadow-lg">
        <form onSubmit={onSubmit} className="flex flex-col gap-6">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex size-14 items-center justify-center rounded-full bg-accent text-primary">
              <Hotel className="size-7" />
            </div>
            <CardTitle className="font-serif text-3xl font-semibold">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">{children}</CardContent>
          <CardFooter className="flex flex-col gap-4">{footer}</CardFooter>
        </form>
      </Card>
    </div>
  );
}
