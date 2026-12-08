import { ChevronDown, Hotel, LogOut } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '@/AuthContext';
import { buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const navClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm font-semibold transition-colors hover:text-primary ${
    isActive ? 'text-primary' : 'text-muted-foreground'
  }`;

export default function Header() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <div className="flex items-center gap-4 sm:gap-8">
          <Link to="/" className="flex items-center gap-2 font-serif text-xl font-semibold">
            <Hotel className="size-6 text-primary" />
            My Hotel
          </Link>
          <NavLink to="/rooms" className={navClass}>
            Rooms
          </NavLink>
          <NavLink to="/book" className={navClass}>
            Book a stay
          </NavLink>
          {user && (
            <NavLink to="/dashboard" className={navClass}>
              My bookings
            </NavLink>
          )}
        </div>

        <nav className="flex items-center gap-2">
          {loading ? null : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger className={buttonVariants({ variant: 'outline' })}>
                {user.username}
                <ChevronDown className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={onLogout}>
                  <LogOut className="size-4" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Link to="/login" className={buttonVariants({ variant: 'ghost' })}>
                Log in
              </Link>
              <Link to="/signup" className={buttonVariants()}>
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
