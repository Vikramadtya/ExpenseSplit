import { Link, useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import {
  BarChart2,
  Check,
  ChevronDown,
  Home,
  LayoutGrid,
  List,
  Plus,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  getCurrentUserOptions,
  getWorkspaceOptions,
  getWorkspacesOptions,
} from '../api/@tanstack/react-query.gen';
import { Sheet } from '../components/ui/Sheet';
import { AddExpenseModal } from '../features/expenses/components/AddExpenseModal';
import { ReceiptSplitModal } from '../features/expenses/components/ReceiptSplitModal';
import { NotificationBell } from '../features/notifications/NotificationBell';
import { ThemeToggle } from '../features/theme/components/ThemeToggle';
import { InviteMemberModal } from '../features/workspaces/components/InviteMemberModal';
import { WorkspaceSettingsModal } from '../features/workspaces/components/WorkspaceSettingsModal';
import { useClickOutside } from '../hooks/useClickOutside';
import { useWorkspaceEvents } from '../realtime/useWorkspaceEvents';
import { useUiStore } from '../store/ui.store';

const TABS = [
  { to: '/dashboard', Icon: Home, label: 'Overview' },
  { to: '/expenses', Icon: List, label: 'Expenses' },
  { to: '/members', Icon: Users, label: 'Members' },
  { to: '/analytics', Icon: BarChart2, label: 'Analytics' },
] as const;

const menuItem =
  'flex w-full min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm text-text-main hover:bg-surface';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { workspaceId?: string };
  const workspaceId = search.workspaceId ?? '';

  const { data: currentUser } = useQuery(getCurrentUserOptions());
  const { data: workspaces = [] } = useQuery(getWorkspacesOptions());
  const { data: workspace } = useQuery({
    ...getWorkspaceOptions({ path: { workspaceId } }),
    enabled: !!workspaceId,
  });

  const adding = useUiStore((s) => s.isAddExpenseOpen);
  const setAdding = useUiStore((s) => s.setAddExpenseOpen);
  const [scanning, setScanning] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<'profile' | 'invite' | 'settings' | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useClickOutside(menu, menuOpen, closeMenu);

  useWorkspaceEvents(workspaceId);

  // Quick add: press "n" anywhere that isn't a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
      if (e.key.toLowerCase() === 'n' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (document.querySelector('[aria-modal="true"]')) return;
        e.preventDefault();
        setAdding(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      setAdding(false);
    };
  }, [setAdding]);

  const name = workspaces.find((w) => w.id === workspaceId)?.name ?? workspace?.name ?? 'Workspace';
  const initial = (currentUser?.name || currentUser?.email || 'U').charAt(0).toUpperCase();
  const isActive = (to: string) => location.pathname.startsWith(to);

  const avatar = (size: string) =>
    currentUser?.avatarUrl ? (
      <img src={currentUser.avatarUrl} alt="" className={`${size} rounded-full`} />
    ) : (
      <span
        className={`${size} flex items-center justify-center rounded-full bg-[var(--slice-cheese)] font-semibold text-[#2b1710]`}
      >
        {initial}
      </span>
    );

  const openFromMenu = (next: 'invite' | 'settings') => {
    setMenuOpen(false);
    setDialog(next);
  };

  const phoneTab = ({ to, Icon, label }: (typeof TABS)[number]) => (
    <Link
      key={to}
      to={to}
      search={{ workspaceId }}
      aria-current={isActive(to) ? 'page' : undefined}
      className={`press flex min-h-14 flex-col items-center justify-center gap-1 text-xs ${isActive(to) ? 'font-semibold text-text-main' : 'font-medium text-text-muted'}`}
    >
      <Icon className="h-5 w-5" strokeWidth={isActive(to) ? 2.5 : 1.8} />
      {label}
    </Link>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-6 border-b border-border bg-background px-4 py-2 md:px-8">
        <div ref={menu} className="relative flex min-w-0 items-center gap-2">
          <Link to="/workspaces" aria-label="ExpenseSplit home">
            <img src="/logo.svg" alt="" className="h-7 w-7" />
          </Link>
          <button
            type="button"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            className="flex min-h-11 min-w-0 items-center gap-1.5 font-display text-lg font-semibold text-text-main"
          >
            <span className="max-w-40 truncate">{name}</span>
            <ChevronDown className="h-4 w-4 shrink-0" />
          </button>
          {menuOpen && (
            <div
              onKeyDown={(e) => e.key === 'Escape' && setMenuOpen(false)}
              className="anim-pop absolute left-0 top-full z-40 mt-1 w-64 rounded-xl border border-border bg-background p-2 shadow-xl"
            >
              <ul className="max-h-60 overflow-y-auto" aria-label="Switch workspace">
                {workspaces.map((w) => (
                  <li key={w.id}>
                    <button
                      type="button"
                      className={menuItem}
                      onClick={() => {
                        setMenuOpen(false);
                        void navigate({ to: location.pathname, search: { workspaceId: w.id } });
                      }}
                    >
                      <span className="flex-1 truncate">{w.name}</span>
                      {w.id === workspaceId && <Check className="h-4 w-4" aria-label="Current" />}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-1 border-t border-border pt-1">
                <button type="button" className={menuItem} onClick={() => openFromMenu('invite')}>
                  <UserPlus className="h-4 w-4" />
                  Invite people
                </button>
                <button type="button" className={menuItem} onClick={() => openFromMenu('settings')}>
                  <Settings className="h-4 w-4" />
                  Workspace settings
                </button>
                <Link to="/workspaces" className={menuItem}>
                  <LayoutGrid className="h-4 w-4" />
                  All workspaces
                </Link>
              </div>
            </div>
          )}
        </div>

        <nav aria-label="Workspace" className="hidden flex-1 items-center gap-1 md:flex">
          {TABS.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              search={{ workspaceId }}
              aria-current={isActive(to) ? 'page' : undefined}
              className={`flex min-h-11 items-center border-b-[3px] px-3 text-sm ${isActive(to) ? 'border-[var(--slice-cheese)] font-semibold text-text-main' : 'border-transparent font-medium text-text-muted hover:text-text-main'}`}
            >
              {label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <NotificationBell />
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="btn hidden bg-[var(--slice-ink)] text-[var(--on-slice)] md:inline-flex"
          >
            <Plus className="h-4 w-4" />
            Add expense
          </button>
          {currentUser && (
            <button
              type="button"
              onClick={() => setDialog('profile')}
              aria-label="Your profile"
              className="flex h-11 w-11 items-center justify-center"
            >
              {avatar('h-9 w-9')}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-28 md:p-8">{children}</main>

      {/* Phones: bottom tab bar with Add in the middle. */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center py-1">
          {TABS.slice(0, 2).map(phoneTab)}
          <button
            type="button"
            onClick={() => setAdding(true)}
            aria-label="Add expense"
            className="press flex h-14 w-14 items-center justify-center justify-self-center rounded-full bg-[var(--slice-cheese)] text-[#2b1710]"
          >
            <Plus className="h-7 w-7" strokeWidth={2.5} />
          </button>
          {TABS.slice(2).map(phoneTab)}
        </div>
      </nav>

      {adding && workspace && (
        <AddExpenseModal
          isOpen
          workspaceId={workspaceId}
          onClose={() => setAdding(false)}
          onScanReceipt={() => {
            setAdding(false);
            setScanning(true);
          }}
        />
      )}
      {scanning && (
        <ReceiptSplitModal isOpen workspaceId={workspaceId} onClose={() => setScanning(false)} />
      )}
      {dialog === 'invite' && (
        <InviteMemberModal isOpen workspaceId={workspaceId} onClose={() => setDialog(null)} />
      )}
      {dialog === 'settings' && workspace && (
        <WorkspaceSettingsModal isOpen workspace={workspace} onClose={() => setDialog(null)} />
      )}
      {dialog === 'profile' && currentUser && (
        <Sheet title="Your profile" width="sm:max-w-sm" onClose={() => setDialog(null)}>
          <div className="flex flex-col items-center gap-2 pb-4 text-center">
            {avatar('h-20 w-20 text-3xl')}
            <p className="text-lg font-semibold text-text-main">
              {currentUser.name || 'Anonymous User'}
            </p>
            <p className="text-sm text-text-muted">{currentUser.email}</p>
          </div>
        </Sheet>
      )}
    </div>
  );
}
