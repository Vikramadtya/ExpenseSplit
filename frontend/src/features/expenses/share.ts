import type { Expense } from '../../api/types.gen';
import { fromMinor, toMinor } from '../../utils/currency';

/** What an expense did to one person: positive means they lent, negative means they owe.
 *  `null` means they had no part in it. */
export function myShare(expense: Expense, userId: string | undefined): number | null {
  const mine = (expense.splits ?? []).filter((s) => s.userId === userId);
  if (mine.length === 0) return expense.paidBy === userId ? expense.amount : null;
  const minor = mine.reduce(
    (sum, s) =>
      sum + toMinor(s.amountPaid, expense.currency) - toMinor(s.amountOwed, expense.currency),
    0,
  );
  return fromMinor(minor, expense.currency);
}

/** Who paid, as the row should say it. */
export function paidByLabel(expense: Expense, nameOf: (id: string) => string): string {
  const payers = (expense.splits ?? []).filter((s) => Number(s.amountPaid) > 0);
  return payers.length > 1
    ? `${payers.length} people`
    : nameOf(payers[0]?.userId ?? expense.paidBy);
}
