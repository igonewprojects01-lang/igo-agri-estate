import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { useFinance, usePlot } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import { formatINR, formatMonths } from '../../utils/format';
import { AnimatedNumber } from '../AnimatedNumber';
import { CashflowSection } from './CashflowSection';
import { Controls } from './Controls';
import { FinancialSummary } from './FinancialSummary';
import { ProjectCard } from './ProjectCard';

export type PaneTab = 'projects' | 'returns';

/** Sits on the same row as the plot picker, so both sides start level. */
export function PaneTabs({ tab, setTab }: { tab: PaneTab; setTab: (t: PaneTab) => void }) {
  const plot = usePlot();
  const items: { key: PaneTab; label: string; sub: string }[] = [
    { key: 'projects', label: 'Projects', sub: `Add to ${plot.label}` },
    { key: 'returns', label: 'Returns', sub: '5-year view' },
  ];
  return (
    <div className="glass-panel flex h-full gap-1.5 p-1.5" role="tablist" aria-label="Projects or returns">
      {items.map((i) => {
        const active = tab === i.key;
        return (
          <button key={i.key} role="tab" aria-selected={active} onClick={() => setTab(i.key)} data-testid={`pane-${i.key}`} className={`relative min-h-[52px] flex-1 rounded-xl px-3 leading-tight transition ${active ? 'text-ivory' : 'text-forest-900 hover:bg-white/50'}`}>
            {active && <motion.span layoutId="pane-pill" className="absolute inset-0 rounded-xl bg-forest-900 shadow-lg" transition={{ type: 'spring', stiffness: 460, damping: 38 }} />}
            <span className="relative block text-sm font-semibold">{i.label}</span>
            <span className={`relative block text-xs ${active ? 'text-ivory/75' : 'text-forest-900/65'}`}>{i.sub}</span>
          </button>
        );
      })}
    </div>
  );
}

function Totals({ onMore }: { onMore: () => void }) {
  const f = useFinance();
  const plot = usePlot();
  const has = f.projectsCost > 0;
  const avg = f.rows.slice(1).reduce((a, r) => a + r.investorProfit, 0) / 5;
  return (
    <div className="shrink-0 border-t border-white/70 bg-forest-900 px-4 py-3 text-ivory">
      <div className="flex items-end justify-between gap-3">
        <div data-testid="kpi-total">
          <div className="text-[13px] text-ivory/75">{plot.label}, land and projects</div>
          <div className="num font-display text-[27px] font-bold leading-tight text-gold-300">
            <AnimatedNumber value={f.totalInvestment} format={formatINR} />
          </div>
        </div>
        <button onClick={onMore} className="min-h-[40px] shrink-0 rounded-xl bg-white/[0.14] px-3.5 text-sm font-semibold hover:bg-white/20">
          See returns
        </button>
      </div>
      <div className="num mt-1 text-[13px] text-ivory/80">{has ? `Profit ${formatINR(avg)} a year · payback ${formatMonths(f.paybackMonthsTotal)}` : 'Bare land. Add a project to see its profit.'}</div>
    </div>
  );
}

export function RightPane({ tab, setTab }: { tab: PaneTab; setTab: (t: PaneTab) => void }) {
  const projects = useEstateStore((s) => s.projects);
  const selections = useEstateStore((s) => s.selections);
  const loadPreset = useEstateStore((s) => s.loadPreset);
  const plot = usePlot();
  // Livestock first, then aquaculture
  const list = useMemo(() => [...projects].sort((a, b) => b.category.localeCompare(a.category)), [projects]);
  const any = Object.keys(selections).length > 0;

  return (
    <div className="flex h-full flex-col">
      <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {tab === 'projects' ? (
          <div className="space-y-3 p-3">
            {list.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
            {any && (
              <button onClick={() => loadPreset('custom')} className="mx-auto block min-h-[40px] rounded-lg px-3 text-sm font-semibold text-forest-700 hover:bg-white/60" data-testid="clear-plot">
                Clear {plot.label}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4 p-4">
            <FinancialSummary />
            <Controls />
            <CashflowSection />
          </div>
        )}
      </div>
      {tab === 'projects' && <Totals onMore={() => setTab('returns')} />}
    </div>
  );
}
