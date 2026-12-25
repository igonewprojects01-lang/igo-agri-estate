import { useFinance } from '../../store/selectors';
import { formatINR, formatMonths, formatPct } from '../../utils/format';
import { AnimatedNumber } from '../AnimatedNumber';

function Figure({ label, value, note, testId }: { label: string; value: React.ReactNode; note?: string; testId?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4" data-testid={testId}>
      <div className="text-sm text-ivory/80">
        {label}
        {note && <span className="num ml-2 text-[13px] text-ivory/60">{note}</span>}
      </div>
      <div className="num shrink-0 text-[17px] font-semibold text-ivory">{value}</div>
    </div>
  );
}

export function FinancialSummary() {
  const f = useFinance();
  const has = f.projectsCost > 0;
  return (
    <div>
      <div className="rounded-2xl bg-forest-900 p-5 text-ivory shadow-[0_18px_40px_-20px_rgba(22,29,20,0.7)]">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0" data-testid="kpi-total">
            <div className="text-sm text-ivory/60">Total investment</div>
            <div className="num mt-1 font-display text-[30px] font-bold leading-none text-gold-300">
              <AnimatedNumber value={f.totalInvestment} format={formatINR} />
            </div>
            <div className="num mt-2 text-[13px] text-ivory/75">
              Land {formatINR(f.landCost)} + projects {formatINR(f.projectsCost)}
            </div>
          </div>
          <div className="shrink-0 rounded-xl bg-white/[0.07] px-3 py-2 text-right">
            <div className="text-xs text-ivory/75">5-year return</div>
            <div className="num text-lg font-semibold text-gold-300">{formatPct(f.roi5Pct)}</div>
          </div>
        </div>

        <div className="mt-4 space-y-2.5 border-t border-white/15 pt-4">
          <Figure label="Year-1 profit" value={<AnimatedNumber value={f.year1Net} format={formatINR} />} note={has ? `${formatPct(f.year1RoiPct, 1)} on total` : 'Add a project'} testId="kpi-y1" />
          <Figure label="Payback" value={has ? formatMonths(f.paybackMonthsTotal) : '—'} note={has ? `projects only ${formatMonths(f.paybackMonthsProjects)}` : undefined} testId="kpi-payback" />
          <Figure label="5-year wealth" value={<AnimatedNumber value={f.wealth5} format={formatINR} />} note="profit and land" testId="kpi-wealth" />
        </div>
      </div>
    </div>
  );
}
