import { formatCurrency } from '../../../utils/currency';

export interface Share {
  id: string;
  name: string;
  amount: number;
}

const FILLS = ['#fff0b8', '#ffe59a', '#fff6d6', '#ffdf82'];
const point = (r: number, turn: number) => {
  const a = turn * 2 * Math.PI - Math.PI / 2;
  return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
};

/** A pizza cut in proportion to each person's debt, with the amounts listed beside it. */
export function PizzaShares({
  shares,
  currency,
  label,
}: {
  shares: Share[];
  currency: string;
  label: string;
}) {
  const total = shares.reduce((sum, s) => sum + s.amount, 0);
  if (total <= 0) return null;
  const slices = shares.map((s, i) => {
    const start = shares.slice(0, i).reduce((sum, p) => sum + p.amount, 0) / total;
    return { ...s, start, size: s.amount / total };
  });

  return (
    <figure className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
      <svg viewBox="-112 -112 224 224" className="w-44 sm:w-56" role="img" aria-label={label}>
        {slices.map((s, i) => {
          const fill = FILLS[i % FILLS.length];
          const mid = s.start + s.size / 2;
          if (slices.length === 1) {
            return (
              <g key={s.id}>
                <circle r="96" fill={fill} stroke="#b9743a" strokeWidth="13" />
                {[0.05, 0.3, 0.55, 0.8].map((t) => (
                  <circle
                    key={t}
                    cx={point(52, t).split(' ')[0]}
                    cy={point(52, t).split(' ')[1]}
                    r="11"
                    fill="#d0392b"
                  />
                ))}
              </g>
            );
          }
          const arc = `${point(96, s.start)}A96 96 0 ${s.size > 0.5 ? 1 : 0} 1 ${point(96, s.start + s.size)}`;
          const [cx, cy] = point(56, mid).split(' ');
          return (
            <g key={s.id} transform={`translate(${point(7, mid)})`}>
              <path d={`M0 0L${arc}Z`} fill={fill} />
              <path d={`M${arc}`} fill="none" stroke="#b9743a" strokeWidth="13" />
              {s.size > 0.07 && <circle cx={cx} cy={cy} r="10" fill="#d0392b" />}
            </g>
          );
        })}
      </svg>
      <figcaption>
        <ul className="space-y-1.5 text-sm">
          {shares.map((s) => (
            <li key={s.id} className="flex justify-between gap-6">
              <span className="font-semibold">{s.name}</span>
              <span className="tabular-nums">{formatCurrency(s.amount, currency)}</span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
