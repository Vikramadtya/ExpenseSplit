import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  getActivityOptions,
  getBalancesOptions,
  getCurrentUserOptions,
  getDebtsOptions,
  getWorkspaceMembersOptions,
  listWorkspaceExpensesOptions,
  nudgeMemberMutation,
} from '../api/@tanstack/react-query.gen';
import { PizzaLoader } from '../components/ui/PizzaLoader';
import {
  DebtSimplificationPanel,
  type Debt,
} from '../features/balances/components/DebtSimplificationPanel';
import { PizzaShares } from '../features/balances/components/PizzaShares';
import { ShareAmount } from '../features/expenses/components/ShareAmount';
import { myShare, paidByLabel } from '../features/expenses/share';
import { useSliceTheme } from '../hooks/useSliceTheme';
import DashboardLayout from '../layouts/DashboardLayout';
import { useUiStore } from '../store/ui.store';
import { formatCurrency } from '../utils/currency';

const shortDate = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });

const heroButton = 'btn border border-current';

export default function DashboardRoute({ workspaceId }: { workspaceId: string }) {
  useSliceTheme();
  const path = { workspaceId };
  const { data: balances, isLoading } = useQuery(getBalancesOptions({ path }));
  const { data: debts = [] } = useQuery(getDebtsOptions({ path, query: { simplified: true } }));
  const { data: members = [] } = useQuery(getWorkspaceMembersOptions({ path }));
  const { data: me } = useQuery(getCurrentUserOptions());
  const { data: expenses = [] } = useQuery(
    listWorkspaceExpensesOptions({ path, query: { sortBy: 'date-desc' } }),
  );
  const { data: activity = [] } = useQuery(getActivityOptions({ path }));
  const setAdding = useUiStore((s) => s.setAddExpenseOpen);
  const [currency, setCurrency] = useState('');
  const [settling, setSettling] = useState<Debt | null>(null);
  const nudge = useMutation(nudgeMemberMutation());

  if (isLoading) {
    return (
      <DashboardLayout>
        <PizzaLoader />
      </DashboardLayout>
    );
  }

  const nameOf = (id: string) =>
    id === me?.id ? 'You' : (members.find((m) => m.id === id)?.name ?? 'Someone');

  const rows = balances?.byCurrency ?? [];
  const active = rows.find((b) => b.currency === currency) ?? rows[0];
  const code = active?.currency ?? 'USD';
  const owed = active?.owedToYou ?? 0;
  const owe = active?.youOwe ?? 0;

  const mine = debts
    .filter((d) => d.currency === code && (owed > 0 ? d.creditor : d.debtor) === me?.id)
    .sort((a, b) => b.amount - a.amount);
  const shares = mine.map((d) => {
    const other = owed > 0 ? d.debtor : d.creditor;
    return { id: other, name: nameOf(other), amount: d.amount };
  });

  const headline =
    owed > 0
      ? `You’re owed ${formatCurrency(owed, code)}`
      : owe > 0
        ? `You owe ${formatCurrency(owe, code)}`
        : 'You’re all settled up';
  const detail =
    shares.length === 0
      ? 'Nothing to pay and nothing to collect.'
      : shares.length === 1
        ? owed > 0
          ? `${shares[0].name} owes you.`
          : `All of it goes to ${shares[0].name}.`
        : owed > 0
          ? `${shares.length} people owe you. ${shares[0].name} has the biggest slice.`
          : `You owe ${shares.length} people.`;

  const remindAll = async () => {
    const results = await Promise.allSettled(
      mine.map((d) => nudge.mutateAsync({ path, body: { userId: d.debtor } })),
    );
    const sent = results.filter((r) => r.status === 'fulfilled').length;
    if (sent) toast.success(sent === 1 ? 'Reminder sent' : `${sent} reminders sent`);
    else toast.error('No reminders sent. You may have already reminded them today.');
  };

  const latest = [
    ...expenses.slice(0, 5).map((e) => ({
      id: e.id,
      date: e.date,
      title: e.description,
      detail: `${shortDate(e.date)}, ${paidByLabel(e, nameOf).replace(/^You$/, 'you')} paid ${formatCurrency(e.amount, e.currency)}`,
      share: <ShareAmount share={myShare(e, me?.id)} currency={e.currency} />,
    })),
    ...activity
      .filter((a) => a.type === 'SETTLEMENT')
      .map((a) => ({
        id: a.id ?? '',
        date: a.date ?? '',
        title: `${a.actionBy} ${(a.description ?? '').replace(/^Paid/, 'paid')}`,
        detail: `${shortDate(a.date ?? '')}, payment`,
        share: (
          <span className="shrink-0 text-sm font-semibold tabular-nums text-text-main">
            {formatCurrency(a.amount ?? 0, a.currency || 'USD')}
          </span>
        ),
      })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  return (
    <DashboardLayout>
      <section
        className="-mx-4 -mt-4 mb-8 px-4 py-8 md:-mx-8 md:-mt-8 md:px-8"
        style={{ background: 'var(--hero-bg)', color: 'var(--hero-text)' }}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6">
          <div className="min-w-0 flex-1 basis-72">
            <h1 className="font-display text-4xl font-bold leading-tight sm:text-6xl">
              {headline}
            </h1>
            <p className="mt-3 text-lg">{detail}</p>
            {rows.length > 1 && (
              <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Currency">
                {rows.map((b) => (
                  <button
                    key={b.currency}
                    type="button"
                    aria-pressed={b.currency === code}
                    onClick={() => setCurrency(b.currency)}
                    className={`min-h-11 rounded-full border border-current px-4 text-sm font-semibold ${b.currency === code ? 'underline underline-offset-4' : 'opacity-70'}`}
                  >
                    {b.currency}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              {mine.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setSettling({ ...mine[0] })}
                    className="btn-primary"
                  >
                    Settle up
                  </button>
                  {owed > 0 && (
                    <button
                      type="button"
                      onClick={() => void remindAll()}
                      disabled={nudge.isPending}
                      className={heroButton}
                    >
                      {mine.length === 1 ? 'Send reminder' : 'Remind everyone'}
                    </button>
                  )}
                </>
              ) : (
                <button type="button" onClick={() => setAdding(true)} className="btn-primary">
                  Add expense
                </button>
              )}
            </div>
          </div>
          <PizzaShares
            shares={shares}
            currency={code}
            label={`${headline}. ${shares.map((s) => `${s.name} ${formatCurrency(s.amount, code)}`).join(', ')}`}
          />
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section>
          <DebtSimplificationPanel
            workspaceId={workspaceId}
            settleRequest={settling}
            onSettleClose={() => setSettling(null)}
          />
        </section>
        <section>
          <div className="mb-2 flex min-h-11 items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-text-main">Latest</h2>
            <Link
              to="/expenses"
              search={{ workspaceId }}
              className="text-sm font-semibold text-text-main underline"
            >
              All expenses
            </Link>
          </div>
          {latest.length === 0 ? (
            <p className="border-t border-border py-6 text-sm text-text-muted">Nothing yet.</p>
          ) : (
            <ul>
              {latest.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-4 border-t border-border py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-text-main">{item.title}</p>
                    <p className="text-xs text-text-muted">{item.detail}</p>
                  </div>
                  {item.share}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
