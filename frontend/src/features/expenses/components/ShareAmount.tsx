import { formatCurrency } from '../../../utils/currency';

/** "you lent" / "you owe", in words as well as colour. */
export function ShareAmount({ share, currency }: { share: number | null; currency: string }) {
  if (share === null || share === 0) {
    return (
      <span className="shrink-0 text-right text-xs text-text-muted">
        {share === null ? 'not involved' : 'all square'}
      </span>
    );
  }
  return (
    <span
      className="shrink-0 whitespace-nowrap text-right"
      style={{ color: share > 0 ? 'var(--owed)' : 'var(--owe)' }}
    >
      <span className="block text-xs">{share > 0 ? 'you lent' : 'you owe'}</span>
      <span className="block font-display text-lg font-semibold tabular-nums">
        {formatCurrency(Math.abs(share), currency)}
      </span>
    </span>
  );
}
