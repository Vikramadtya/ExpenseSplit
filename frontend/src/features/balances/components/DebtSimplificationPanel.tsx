import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { categoryStyle } from '../../categories/useCategories';
import { getCurrentUserOptions, nudgeMemberMutation } from '../../../api/@tanstack/react-query.gen';
import { getCurrencySymbol, inputStep } from '../../../utils/currency';
import { PaymentLinks } from '../../payments/PaymentLinks';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getDebtsOptions,
  getWorkspaceMembersOptions,
  createSettlementMutation,
} from '../../../api/@tanstack/react-query.gen';
import { Sheet } from '../../../components/ui/Sheet';
import { formatCurrency } from '../../../utils/currency';

interface Props {
  workspaceId: string;
  /** Lets the page's "Settle up" button open the payment sheet for one debt. */
  settleRequest?: Debt | null;
  onSettleClose?: () => void;
}

export interface Debt {
  debtor: string;
  creditor: string;
  amount: number;
  currency?: string;
}

export const DebtSimplificationPanel: React.FC<Props> = ({
  workspaceId,
  settleRequest,
  onSettleClose,
}) => {
  const queryClient = useQueryClient();
  const [isSimplificationEnabled, setIsSimplificationEnabled] = useState(true);

  const { data: debts = [] } = useQuery(
    getDebtsOptions({
      path: { workspaceId },
      query: { simplified: isSimplificationEnabled },
    }),
  );
  const { data: members = [] } = useQuery(getWorkspaceMembersOptions({ path: { workspaceId } }));

  const settleMutation = useMutation(createSettlementMutation());

  const getMemberName = (id: string) => members.find((m: any) => m.id === id)?.name || 'Unknown';

  const [confirmDebt, setConfirmDebt] = useState<Debt | null>(null);
  const [settleAmount, setSettleAmount] = useState<string>('');
  const openSettle = (debt: Debt) => {
    setConfirmDebt(debt);
    setSettleAmount(String(debt.amount));
  };
  const [seenRequest, setSeenRequest] = useState<Debt | null | undefined>(null);
  if (settleRequest !== seenRequest) {
    setSeenRequest(settleRequest);
    if (settleRequest) openSettle(settleRequest);
  }
  const closeSettle = () => {
    setConfirmDebt(null);
    onSettleClose?.();
  };

  const { data: me } = useQuery(getCurrentUserOptions());
  const nudge = useMutation({
    ...nudgeMemberMutation(),
    onSuccess: () => toast.success('Reminder sent'),
    onError: (e: any) =>
      toast.error(
        e?.statusCode === 429 ? 'You already reminded them today' : 'Could not send reminder',
      ),
  });

  const handleSettle = async () => {
    if (confirmDebt && settleAmount) {
      try {
        await settleMutation.mutateAsync({
          path: { workspaceId },
          // One key per click: a retry of this request can never record the payment twice.
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: {
            payerId: confirmDebt.debtor,
            payeeId: confirmDebt.creditor,
            amount: parseFloat(settleAmount),
            currency: confirmDebt.currency,
            date: new Date().toISOString(),
          } as any,
        });
      } catch {
        toast.error('Could not record the payment');
        return;
      }
      queryClient.invalidateQueries();
      closeSettle();
    }
  };

  const mine = (d: Debt) => d.debtor === me?.id || d.creditor === me?.id;
  const ordered = [...debts].sort(
    (a, b) => Number(mine(b)) - Number(mine(a)) || b.amount - a.amount,
  );
  const who = (id: string) => (id === me?.id ? 'You' : getMemberName(id));
  const sentence = (d: Debt) =>
    `${who(d.debtor)} ${d.debtor === me?.id ? 'owe' : 'owes'} ${d.creditor === me?.id ? 'you' : getMemberName(d.creditor)}`;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-semibold text-text-main">Who owes whom</h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-text-muted">
          <input
            type="checkbox"
            checked={isSimplificationEnabled}
            onChange={() => setIsSimplificationEnabled(!isSimplificationEnabled)}
            className="h-4 w-4 accent-[var(--slice-ink)]"
          />
          Simplify debts
        </label>
      </div>

      {ordered.length === 0 ? (
        <p className="border-t border-border py-6 text-sm text-text-muted">
          No outstanding debts. Everyone is square.
        </p>
      ) : (
        <ul>
          {ordered.map((debt) => (
            <li
              key={`${debt.debtor}-${debt.creditor}-${debt.currency}`}
              className="flex flex-wrap items-center gap-3 border-t border-border py-4"
            >
              <span
                aria-hidden
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-semibold"
                style={categoryStyle(getMemberName(debt.debtor))}
              >
                {getMemberName(debt.debtor).charAt(0).toUpperCase()}
              </span>
              <div className="min-w-32 flex-1">
                <p className="text-sm font-semibold text-text-main">{sentence(debt)}</p>
                <p
                  className="font-display text-xl font-semibold tabular-nums text-text-main"
                  style={
                    mine(debt)
                      ? { color: debt.creditor === me?.id ? 'var(--owed)' : 'var(--owe)' }
                      : undefined
                  }
                >
                  {formatCurrency(debt.amount, debt.currency || 'USD')}
                </p>
              </div>
              <div className="flex gap-2">
                {debt.creditor === me?.id && (
                  <button
                    type="button"
                    onClick={() =>
                      nudge.mutate({ path: { workspaceId }, body: { userId: debt.debtor } })
                    }
                    disabled={nudge.isPending}
                    aria-label={`Remind ${getMemberName(debt.debtor)}`}
                    className="btn-ghost"
                  >
                    Remind
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openSettle(debt)}
                  aria-label={`Record payment: ${sentence(debt)}`}
                  className="btn-secondary"
                >
                  Record payment
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {confirmDebt && (
        <Sheet
          title="Record payment"
          subtitle={`From ${getMemberName(confirmDebt.debtor)} to ${getMemberName(confirmDebt.creditor)}`}
          width="sm:max-w-sm"
          onClose={closeSettle}
          footer={
            <button
              type="button"
              onClick={handleSettle}
              disabled={!settleAmount || parseFloat(settleAmount) <= 0 || settleMutation.isPending}
              className="btn-primary w-full"
            >
              {settleMutation.isPending ? 'Saving…' : 'Record payment'}
            </button>
          }
        >
          <label className="field-label" htmlFor="settle-amount">
            Amount ({getCurrencySymbol(confirmDebt.currency || 'USD')})
          </label>
          <input
            id="settle-amount"
            type="number"
            step={inputStep(confirmDebt.currency || 'USD')}
            min="0"
            max={confirmDebt.amount}
            className="field"
            value={settleAmount}
            onChange={(e) => setSettleAmount(e.target.value)}
          />
          <p className="mb-4 mt-1 text-xs text-text-muted">
            Full amount: {formatCurrency(confirmDebt.amount, confirmDebt.currency || 'USD')}
          </p>
          <PaymentLinks
            payeeId={confirmDebt.creditor}
            amount={parseFloat(settleAmount) || 0}
            currency={confirmDebt.currency || 'USD'}
          />
        </Sheet>
      )}
    </div>
  );
};
