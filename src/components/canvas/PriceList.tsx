import { useMemo } from 'react';
import { ESTATE_TOTAL_CENTS, ESTATE_TOTAL_SQFT, plotCommercials } from '../../data/estatePlan';
import { computeFinance } from '../../engine/finance';
import { useEstateStore } from '../../store/useEstateStore';
import { formatINR, formatNum } from '../../utils/format';

/** Plot-wise commercial calculation, as in the quotation, plus what is planned on each plot. */
export function PriceList() {
  const { plots, plotId, plans, selections, projects, scenario, share, setPlot } = useEstateStore((s) => s);
  const rows = useMemo(
    () =>
      plots.map((p) => {
        const sel = p.id === plotId ? selections : plans[p.id]?.selections ?? {};
        const f = computeFinance(p, projects, sel, scenario, share);
        return { p, land: plotCommercials(p).total, units: Object.values(sel).reduce((a, b) => a + b, 0), cost: f.projectsCost, avg: f.rows.slice(1).reduce((a, r) => a + r.investorProfit, 0) / 5 };
      }),
    [plots, plotId, selections, plans, projects, scenario, share],
  );
  const sum = (k: 'land' | 'units' | 'cost' | 'avg') => rows.reduce((a, r) => a + r[k], 0);
  const th = 'px-3 py-3 text-right font-medium';
  const td = 'px-3 py-3.5 text-right';
  return (
    <div className="absolute inset-0 overflow-auto bg-white/60 p-4 sm:p-6" data-testid="price-list">
      <h2 className="font-display text-2xl font-bold">Plot prices and plans</h2>
      <p className="mt-1 text-sm text-forest-900/65">Land at ₹210 per sq.ft. plus 18% GST, which is ₹247.80 per sq.ft. Click a plot to select it.</p>
      <div className="mt-4 overflow-x-auto">
        <table className="num w-full min-w-[640px] text-sm">
          <thead className="text-[13px] text-forest-900/60">
            <tr>
              <th className="px-3 py-3 text-left font-medium">Plot</th>
              <th className={th}>Cents</th>
              <th className={th}>Sq.ft.</th>
              <th className={th}>Land incl. GST</th>
              <th className={th}>Units</th>
              <th className={th}>Project cost</th>
              <th className={th}>Profit a year</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.p.id} onClick={() => setPlot(r.p.id)} className={`cursor-pointer border-t border-forest-900/10 ${r.p.id === plotId ? 'bg-gold-400/30 font-semibold' : 'hover:bg-white/60'}`} data-testid={`mp-row-${r.p.id}`}>
                <td className="px-3 py-3.5 text-left">{r.p.label}</td>
                <td className={td}>{r.p.cents ?? '–'}</td>
                <td className={td}>{formatNum(r.p.sqft ?? 0, 2)}</td>
                <td className={td}>{formatINR(r.land)}</td>
                <td className={td}>{r.units || '–'}</td>
                <td className={td}>{r.cost ? formatINR(r.cost) : '–'}</td>
                <td className={td}>{r.avg ? formatINR(r.avg) : '–'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-forest-900/30 font-semibold">
            <tr>
              <td className="px-3 py-3.5 text-left">Whole estate</td>
              <td className={td}>{ESTATE_TOTAL_CENTS}</td>
              <td className={td}>{formatNum(ESTATE_TOTAL_SQFT, 2)}</td>
              <td className={td}>{formatINR(sum('land'))}</td>
              <td className={td}>{sum('units') || '–'}</td>
              <td className={td}>{formatINR(sum('cost'))}</td>
              <td className={td}>{formatINR(sum('avg'))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
