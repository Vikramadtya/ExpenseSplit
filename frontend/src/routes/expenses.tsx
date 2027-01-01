import { useState } from 'react';
import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useDebounced } from '../hooks/useDebounced';
import DashboardLayout from '../layouts/DashboardLayout';
import {
  listWorkspaceExpensesOptions,
  getWorkspaceMembersOptions,
  getCurrentUserOptions,
  deleteExpenseMutation,
  restoreExpenseMutation,
} from '../api/@tanstack/react-query.gen';
import { formatCurrency } from '../utils/currency';
import { Search, SlidersHorizontal, X, Hash, ChevronDown } from 'lucide-react';
import { EditExpenseModal } from '../features/expenses/components/EditExpenseModal';
import { CurrencySelect } from '../features/currency/CurrencySelect';
import { DataTransferMenu } from '../features/data/DataTransferMenu';
import { RecurringList } from '../features/recurring/RecurringList';
import { CategoryManager } from '../features/categories/CategoryManager';
import { CategoryPicker } from '../features/categories/CategoryPicker';
import { useCategories } from '../features/categories/useCategories';
import { TagInput } from '../features/tags/TagInput';
import { ExpenseComments } from '../features/expenses/components/ExpenseComments';
import { ShareAmount } from '../features/expenses/components/ShareAmount';
import { myShare, paidByLabel } from '../features/expenses/share';
import { useSliceTheme } from '../hooks/useSliceTheme';
import { useUiStore } from '../store/ui.store';
import toast from 'react-hot-toast';

const SORTS = {
  'date-desc': 'Newest first',
  'date-asc': 'Oldest first',
  'amount-desc': 'Highest amount',
  'amount-asc': 'Lowest amount',
} as const;

const SPLIT_NAMES: Record<string, string> = {
  EQUAL: 'equally',
  EXACT: 'by exact amounts',
  PERCENTAGE: 'by percentages',
  SHARES: 'by shares',
  ITEMIZED: 'by items',
};

const dayHeading = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export default function ExpensesPage({ workspaceId }: { workspaceId: string }) {
  useSliceTheme();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search, 250);
  const [filterCurrency, setFilterCurrency] = useState('ALL');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterTags, setFilterTags] = useState<string[]>([]);
  const [managingCategories, setManagingCategories] = useState(false);
  const { iconOf, styleOf, pathOf } = useCategories(workspaceId);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'>(
    'date-desc',
  );

  const listOptions = listWorkspaceExpensesOptions({
    path: { workspaceId },
    query: {
      search: debouncedSearch || undefined,
      currency: filterCurrency !== 'ALL' ? filterCurrency : undefined,
      category: filterCategory !== 'ALL' ? filterCategory : undefined,
      tags: filterTags.length ? filterTags.join(',') : undefined,
      sortBy,
    },
  });
  // Keep showing the previous results while a new filter loads, instead of flashing a skeleton.
  const { data: expenses = [], isLoading } = useQuery({
    ...listOptions,
    placeholderData: keepPreviousData,
  });

  const { data: members = [] } = useQuery(getWorkspaceMembersOptions({ path: { workspaceId } }));
  const deleteMutation = useMutation(deleteExpenseMutation());
  const restoreMutation = useMutation(restoreExpenseMutation());

  const { data: me } = useQuery(getCurrentUserOptions());
  const nameOf = (id: string) =>
    id === me?.id ? 'You' : (members.find((m) => m.id === id)?.name ?? 'Unknown');
  const setAdding = useUiStore((state) => state.setAddExpenseOpen);

  const editingExpenseId = useUiStore((state) => state.editingExpenseId);
  const setEditingExpenseId = useUiStore((state) => state.setEditingExpenseId);

  // Deleting is instant and undoable: the row disappears at once, and the toast offers Undo.
  const handleDelete = async (id: string) => {
    const previous = queryClient.getQueryData<any[]>(listOptions.queryKey);
    queryClient.setQueryData<any[]>(listOptions.queryKey, (old) => old?.filter((e) => e.id !== id));
    try {
      await deleteMutation.mutateAsync({ path: { expenseId: id } });
    } catch {
      queryClient.setQueryData(listOptions.queryKey, previous);
      toast.error('Could not delete the expense');
      return;
    }
    queryClient.invalidateQueries();

    toast(
      (t) => (
        <span className="flex items-center gap-3">
          Expense deleted
          <button
            className="font-semibold text-[#ffd25a] hover:underline"
            onClick={async () => {
              toast.dismiss(t.id);
              await restoreMutation.mutateAsync({ path: { expenseId: id } });
              queryClient.invalidateQueries();
            }}
          >
            Undo
          </button>
        </span>
      ),
      { duration: 8000 },
    );
  };

  const editingExpense = expenses.find((e) => e.id === editingExpenseId);

  const chips = [
    ...(filterCurrency !== 'ALL'
      ? [{ label: filterCurrency, clear: () => setFilterCurrency('ALL') }]
      : []),
    ...(filterCategory !== 'ALL'
      ? [{ label: pathOf(filterCategory), clear: () => setFilterCategory('ALL') }]
      : []),
    ...filterTags.map((tag) => ({
      label: `#${tag}`,
      clear: () => setFilterTags((t) => t.filter((x) => x !== tag)),
    })),
    ...(sortBy !== 'date-desc'
      ? [{ label: SORTS[sortBy], clear: () => setSortBy('date-desc') }]
      : []),
  ];
  const filtering = chips.length > 0 || search !== '';
  const clearAll = () => {
    setSearch('');
    setFilterCurrency('ALL');
    setFilterCategory('ALL');
    setFilterTags([]);
    setSortBy('date-desc');
  };

  // The server already filtered and sorted; date order is shown day by day.
  const groups: { heading: string; rows: typeof expenses }[] = [];
  for (const expense of expenses) {
    const heading = sortBy.startsWith('date') ? dayHeading(expense.date) : SORTS[sortBy];
    const last = groups[groups.length - 1];
    if (last?.heading === heading) last.rows.push(expense);
    else groups.push({ heading, rows: [expense] });
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-bold text-text-main">Expenses</h1>
          <DataTransferMenu workspaceId={workspaceId} />
        </header>

        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="search"
              aria-label="Search expenses"
              placeholder="Search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="field w-full pl-9"
            />
          </div>
          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((o) => !o)}
            className="btn-secondary"
          >
            <SlidersHorizontal className="h-4 w-4" />
            {chips.length ? `Filter (${chips.length})` : 'Filter'}
          </button>
        </div>

        {filtersOpen && (
          <div className="anim-pop relative z-10 grid gap-3 rounded-2xl bg-surface p-4 sm:grid-cols-3">
            <CurrencySelect
              value={filterCurrency}
              onChange={setFilterCurrency}
              allLabel="All currencies"
              ariaLabel="Currency filter"
              className="field"
            />
            <CategoryPicker
              workspaceId={workspaceId}
              value={filterCategory}
              onChange={setFilterCategory}
              allLabel="All categories"
              onManage={() => setManagingCategories(true)}
              variant="bar"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort"
              className="field"
            >
              {Object.entries(SORTS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <div className="sm:col-span-3">
              <TagInput
                workspaceId={workspaceId}
                value={filterTags}
                onChange={setFilterTags}
                placeholder="Filter by tag…"
              />
            </div>
          </div>
        )}

        {chips.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {chips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.clear}
                aria-label={`Remove filter ${chip.label}`}
                className="anim-chip flex min-h-9 items-center gap-2 rounded-full bg-[var(--slice-cheese)] px-3 text-sm font-semibold text-[#2b1710]"
              >
                {chip.label}
                <X className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        )}

        <RecurringList workspaceId={workspaceId} />

        {isLoading ? (
          <div aria-busy="true" aria-label="Loading expenses">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex items-center gap-4 border-t border-border py-4">
                <div className="skeleton h-10 w-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-4 w-1/3" />
                  <div className="skeleton h-3 w-1/4" />
                </div>
                <div className="skeleton h-5 w-20" />
              </div>
            ))}
          </div>
        ) : expenses.length === 0 ? (
          <div className="py-16 text-center">
            <p className="font-semibold text-text-main">
              {filtering ? 'No expenses match.' : 'No expenses yet.'}
            </p>
            <button
              type="button"
              onClick={filtering ? clearAll : () => setAdding(true)}
              className="btn-secondary mt-4"
            >
              {filtering ? 'Clear search and filters' : 'Add the first one'}
            </button>
          </div>
        ) : (
          groups.map((group) => (
            <section key={group.heading}>
              <h2 className="px-2 pb-2 pt-3 text-sm font-semibold text-text-muted">
                {group.heading}
              </h2>
              <ul>
                {group.rows.map((expense) => {
                  const open = openId === expense.id;
                  return (
                    <li
                      key={expense.id}
                      className={`border-t border-border ${open ? 'bg-surface' : ''}`}
                    >
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpenId(open ? null : expense.id)}
                        className="flex w-full items-center gap-3 px-2 py-3 text-left"
                      >
                        <span
                          aria-hidden
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg"
                          style={styleOf(expense.category)}
                        >
                          {iconOf(expense.category)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-text-main">
                            {expense.description}
                          </span>
                          <span className="block text-sm text-text-muted">
                            {paidByLabel(expense, nameOf)} paid{' '}
                            {formatCurrency(expense.amount, expense.currency)}
                          </span>
                        </span>
                        <ShareAmount share={myShare(expense, me?.id)} currency={expense.currency} />
                        <ChevronDown
                          aria-hidden
                          className={`h-4 w-4 shrink-0 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`}
                        />
                      </button>

                      {open && (
                        <div className="anim-fade">
                          <div className="space-y-3 px-2 pb-4">
                            <p className="text-sm text-text-muted">
                              {pathOf(expense.category)}, split{' '}
                              {SPLIT_NAMES[expense.splitType] ?? expense.splitType.toLowerCase()}
                            </p>
                            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-text-main">
                              {(expense.splits ?? [])
                                .filter((s) => Number(s.amountOwed) > 0)
                                .map((s) => (
                                  <li key={s.id}>
                                    {nameOf(s.userId)}{' '}
                                    <strong className="font-semibold tabular-nums">
                                      {formatCurrency(Number(s.amountOwed), expense.currency)}
                                    </strong>
                                  </li>
                                ))}
                            </ul>
                            {!!expense.tags?.length && (
                              <div className="flex flex-wrap gap-2">
                                {expense.tags.map((tag) => (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() =>
                                      setFilterTags((t) => (t.includes(tag) ? t : [...t, tag]))
                                    }
                                    className="pill"
                                  >
                                    <Hash className="h-3 w-3" />
                                    {tag}
                                  </button>
                                ))}
                              </div>
                            )}
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingExpenseId(expense.id)}
                                className="btn-secondary"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDelete(expense.id)}
                                className="btn-ghost text-red-600 dark:text-red-400"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                          <ExpenseComments expenseId={expense.id} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>

      {managingCategories && (
        <CategoryManager workspaceId={workspaceId} onClose={() => setManagingCategories(false)} />
      )}

      {editingExpenseId && editingExpense && (
        <EditExpenseModal
          expense={editingExpense}
          workspaceId={workspaceId}
          isOpen={true}
          onClose={() => setEditingExpenseId(null)}
        />
      )}
    </DashboardLayout>
  );
}
