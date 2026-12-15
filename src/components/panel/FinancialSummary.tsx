import type { ReactNode } from 'react';
import { useFinance } from '../../store/selectors';
import { formatINR, formatINRShort, formatINRWords, formatMonths, formatPct } from '../../utils/format';
import { AnimatedNumber } from '../AnimatedNumber';

function Kpi({ label, value, sub, accent, testId }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean; testId?: string }) {
  return (
    <div className={`rounded-2xl px-3 py-2.5 ${accent ? 'bg-gold-500/15 ring-1 ring-gold-500/40' : 'bg-white/[0.06]'}`} data-testid={testId}>
      <div className="eyebrow text-ivory/55">{label}</div>
      <div className={`mt-0.5 text-[17px] font-semibold leading-tight ${accent ? 'text-gold-400' : 'text-ivory'}`}>{value}</div>
      {sub && <div className="num mt-0.5 text-[11px] text-ivory/50">{sub}</div>}
    </div>
  );
}

export function FinancialSummary() {
  const f = useFinance();
  return (
    <div className="z-10 px-4 pb-3 pt-4 backdrop-blur-sm [@media(min-height:880px)]:sticky [@media(min-height:880px)]:top-0">
      <div className="relative overflow-hidden rounded-3xl bg-forest-900 p-4 text-ivory shadow-[0_16px_40px_rgba(6,44,34,0.35)]">
        <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-gold-500/20 blur-3xl" />
        <div className="relative mb-3 flex items-baseline justify-between">
          <div>
            <div className="eyebrow text-gold-400">Investment Summary</div>
            <div className="text-[11px] text-ivory/50">Investor share {f.investorPct}% · land retained in your name</div>
          </div>
          <div className="text-right">
            <div className="eyebrow text-ivory/50">5-yr return on total</div>
            <div className="num text-sm font-semibold text-gold-400">{formatPct(f.roi5Pct)}</div>
          </div>
        </div>
        <div className="relative grid grid-cols-3 gap-2">
          <Kpi label="Land Cost" value={<AnimatedNumber value={f.landCost} format={formatINR} />} sub={formatINRWords(f.landCost)} />
          <Kpi label="Projects Cost" value={<AnimatedNumber value={f.projectsCost} format={formatINR} />} sub={formatINRWords(f.projectsCost)} />
          <Kpi label="Total Investment" accent value={<AnimatedNumber value={f.totalInvestment} format={formatINR} />} sub={formatINRWords(f.totalInvestment)} testId="kpi-total" />
          <Kpi
            label="Year-1 Net Profit"
            value={<AnimatedNumber value={f.year1Net} format={formatINRShort} />}
            sub={`${formatPct(f.year1RoiPct, 1)} on total`}
            testId="kpi-y1"
          />
          <Kpi
            label="Payback (Total)"
            value={<span className="num">{f.projectsCost > 0 ? formatMonths(f.paybackMonthsTotal) : '—'}</span>}
            sub={f.projectsCost > 0 ? `Projects only: ${formatMonths(f.paybackMonthsProjects)}` : 'Add a project'}
            testId="kpi-payback"
          />
          <Kpi
            label="5-Year Wealth"
            accent
            value={<AnimatedNumber value={f.wealth5} format={formatINRShort} />}
            sub={`Profit ${formatINRShort(f.cumulative5)} + Land ${formatINRShort(f.landValue5)}`}
            testId="kpi-wealth"
          />
        </div>
      </div>
    </div>
  );
}
