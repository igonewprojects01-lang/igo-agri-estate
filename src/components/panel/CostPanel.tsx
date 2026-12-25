import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { SCENARIOS, SHARE_MODELS } from '../../data/projectsData';
import { computeFinance, projectMetrics, projectPnl } from '../../engine/finance';
import { useFinance, useLayout, usePlot, useProjectMap } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { Project, Scenario, Selections, ShareModel } from '../../types';
import { formatINR, formatMonths, formatNum } from '../../utils/format';
import { AnimatedNumber } from '../AnimatedNumber';
import { IconX } from '../icons';

/** Yearly averages over five years for every selected project, times its number of units. */
function linesOf(selections: Selections, map: Map<string, Project>, scenario: Scenario, share: ShareModel) {
  return Object.entries(selections).flatMap(([id, qty]) => {
    const p = map.get(id);
    if (!p || !qty) return [];
    const pnl = projectPnl(p, scenario, share);
    return [{ p, qty, cost: p.cost * qty, sales: (pnl.reduce((a, r) => a + r.revenue, 0) / pnl.length) * qty, profit: projectMetrics(p, scenario, share).avgInvestor * qty }];
  });
}
const sum = <T,>(list: T[], pick: (x: T) => number) => list.reduce((a, x) => a + pick(x), 0);

/** Under the layout: what the selected plot and its projects cost, sell and earn, line by line. */
export function CostPanel({ onDetails, onHide }: { onDetails: () => void; onHide?: () => void }) {
  const plot = usePlot();
  const layout = useLayout();
  const f = useFinance();
  const map = useProjectMap();
  const plots = useEstateStore((s) => s.plots);
  const plans = useEstateStore((s) => s.plans);
  const projects = useEstateStore((s) => s.projects);
  const selections = useEstateStore((s) => s.selections);
  const scenario = useEstateStore((s) => s.scenario);
  const share = useEstateStore((s) => s.share);

  const lines = useMemo(() => linesOf(selections, map, scenario, share), [selections, map, scenario, share]);
  const sales = sum(lines, (l) => l.sales);
  const profit = sum(lines, (l) => l.profit);
  const has = lines.length > 0;

  // Other plots the client has already planned, for the all-plots total
  const others = useMemo(
    () =>
      plots
        .filter((p) => p.id !== plot.id && Object.keys(plans[p.id]?.selections ?? {}).length > 0)
        .map((p) => {
          const sel = plans[p.id].selections;
          const l = linesOf(sel, map, scenario, share);
          return { cost: computeFinance(p, projects, sel, scenario, share).totalInvestment, sales: sum(l, (x) => x.sales), profit: sum(l, (x) => x.profit) };
        }),
    [plots, plot.id, plans, map, projects, scenario, share],
  );
  const all = has && others.length > 0 ? { n: others.length + 1, cost: f.totalInvestment + sum(others, (o) => o.cost), sales: sales + sum(others, (o) => o.sales), profit: profit + sum(others, (o) => o.profit) } : null;

  const total = layout.site.totalSqft;
  const road = (layout.site.infraSqft / total) * 100;
  const used = (layout.footprintSqft / total) * 100;
  const profitLabel = share === 'self' ? 'Profit a year' : `Your ${SHARE_MODELS[share].investorPct}% profit`;
  const td = 'whitespace-nowrap px-2 py-[5px] text-right';
  const first = 'px-2 py-[5px] text-left';
  const line = 'border-t border-forest-900/10';

  return (
    <div className="cost flex h-full flex-col" data-testid="cost-panel">
      <p className="sr-only" role="status">
        {plot.label}: {has ? `${lines.map((l) => `${l.qty} ${l.p.name}`).join(', ')}. Total investment ${formatINR(f.totalInvestment)}, profit ${formatINR(profit)} a year.` : 'no projects selected.'}
      </p>

      {/* land use */}
      <div className="num flex min-h-[36px] shrink-0 items-center gap-x-3 whitespace-nowrap border-b border-forest-900/10 px-3.5 text-[13px]">
        <span className="font-semibold">
          {plot.label}: {formatNum(total)} sq.ft.
        </span>
        <div className="h-2.5 min-w-[36px] flex-1 overflow-hidden rounded-full bg-forest-900/[0.14]" role="img" aria-label={`${Math.round(road + used)} percent of the plot is used`}>
          <div className="flex h-full">
            <div className="h-full bg-[#B9A77D]" style={{ width: `${road}%` }} />
            <motion.div className="h-full bg-forest-700" initial={false} animate={{ width: `${used}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
          </div>
        </div>
        <span className="cost-roomy text-forest-900/85">
          <i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[#B9A77D] align-middle" />
          Road 12%
        </span>
        <span className="cost-roomy text-forest-900/85">
          <i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-forest-700 align-middle" />
          Projects <span data-testid="area-util">{used.toFixed(0)}%</span>
        </span>
        <span className="font-semibold">
          <span data-testid="area-free">{formatNum(layout.freeSqft)}</span> sq.ft. free
        </span>
        {scenario !== 'base' && <span className="cost-roomy rounded-full bg-gold-300/70 px-2.5 py-0.5 font-semibold">{SCENARIOS[scenario].label} yields</span>}
        {onHide && (
          <button onClick={onHide} className="-mr-2 grid h-9 w-9 place-items-center rounded-lg hover:bg-white/70" aria-label="Hide cost and profit">
            <IconX />
          </button>
        )}
      </div>

      <div className="cost-body">
        <div className="cost-scroll px-1.5">
          <table className="num w-full border-separate border-spacing-0 text-sm" data-testid="cost-table">
            <thead className="text-[13px] text-forest-900/85">
              <tr>
                <th className={`${first} font-medium`}>Item</th>
                <th className={`${td} font-medium`}>Cost</th>
                <th className={`${td} cost-roomy font-medium`}>Sales a year</th>
                <th className={`${td} font-medium`}>{profitLabel}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={`${first} ${line}`}>Land, {plot.label}</td>
                <td className={`${td} ${line}`}>{formatINR(f.landCost)}</td>
                <td className={`${td} ${line} cost-roomy`}>–</td>
                <td className={`${td} ${line}`}>–</td>
              </tr>
              {lines.map((l) => (
                <motion.tr key={`${l.p.id}-${l.qty}`} initial={{ backgroundColor: 'rgba(216,185,138,0.8)' }} animate={{ backgroundColor: 'rgba(216,185,138,0)' }} transition={{ duration: 1.8 }} data-testid={`line-${l.p.id}`}>
                  <td className={`${first} ${line}`}>
                    {l.p.name}
                    <span className="ml-1.5 whitespace-nowrap font-semibold text-forest-700">× {l.qty}</span>
                  </td>
                  <td className={`${td} ${line}`}>
                    {formatINR(l.cost)}
                    {l.p.exGst && <span className="cost-gst text-xs text-forest-900/80">+ GST</span>}
                  </td>
                  <td className={`${td} ${line} cost-roomy`}>{formatINR(l.sales)}</td>
                  <td className={`${td} ${line} font-semibold text-forest-700`}>{formatINR(l.profit)}</td>
                </motion.tr>
              ))}
              {!has && (
                <tr>
                  <td colSpan={4} className={`${line} px-2 py-3 text-left text-forest-900/85`}>
                    Select a project to see its cost and profit here.
                  </td>
                </tr>
              )}
            </tbody>
            {has && (
              <tfoot className="font-semibold">
                <tr data-testid="total-row">
                  <td className={`${first} border-t-2 border-forest-900/35`}>Total</td>
                  <td className={`${td} border-t-2 border-forest-900/35`}>{formatINR(f.totalInvestment)}</td>
                  <td className={`${td} cost-roomy border-t-2 border-forest-900/35`}>{formatINR(sales)}</td>
                  <td className={`${td} border-t-2 border-forest-900/35 text-forest-700`}>{formatINR(profit)}</td>
                </tr>
                {all && (
                  <tr data-testid="all-row">
                    <td className={`${first} ${line}`}>All {all.n} planned plots</td>
                    <td className={`${td} ${line}`}>{formatINR(all.cost)}</td>
                    <td className={`${td} ${line} cost-roomy`}>{formatINR(all.sales)}</td>
                    <td className={`${td} ${line} text-forest-700`}>{formatINR(all.profit)}</td>
                  </tr>
                )}
              </tfoot>
            )}
          </table>
        </div>

        <div className="cost-kpis bg-forest-900 text-ivory">
          <div data-testid="kpi-total">
            <div className="whitespace-nowrap text-[13px] text-ivory/90">Total investment</div>
            <div className="num text-lg font-bold leading-tight">
              <AnimatedNumber value={f.totalInvestment} format={formatINR} />
            </div>
          </div>
          <div data-testid="kpi-profit">
            <div className="whitespace-nowrap text-[13px] text-ivory/90">{profitLabel}</div>
            <div className="num text-lg font-bold leading-tight text-gold-300">
              <AnimatedNumber value={profit} format={formatINR} />
            </div>
          </div>
          <div data-testid="kpi-payback">
            <div className="whitespace-nowrap text-[13px] text-ivory/90">Payback</div>
            <div className="num text-lg font-bold leading-tight">{has ? formatMonths(f.paybackMonthsTotal) : '–'}</div>
          </div>
          <div className="cost-wealth" data-testid="kpi-wealth">
            <div className="whitespace-nowrap text-[13px] text-ivory/90">5-year wealth</div>
            <div className="num text-lg font-bold leading-tight">
              <AnimatedNumber value={f.wealth5} format={formatINR} />
            </div>
          </div>
          <button onClick={onDetails} className="cost-more min-h-[38px] whitespace-nowrap rounded-xl bg-white/[0.16] px-3.5 text-sm font-semibold hover:bg-white/25" data-testid="returns-btn">
            5-year returns
          </button>
        </div>
      </div>
    </div>
  );
}
