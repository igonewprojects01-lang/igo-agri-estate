import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { ESTATE_TOTAL_CENTS, ESTATE_TOTAL_SQFT, PLAN_BOREWELL, PLAN_ENTRY, PLAN_ROADS, PLAN_VIEWBOX, plotCommercials } from '../../data/estatePlan';
import { computeFinance } from '../../engine/finance';
import { useEstateStore } from '../../store/useEstateStore';
import type { Plot } from '../../types';
import { formatINRShort, formatNum } from '../../utils/format';

const pts = (poly: [number, number][]) => poly.map(([x, y]) => `${x},${y}`).join(' ');

function centroid(poly: [number, number][]): [number, number] {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    const f = x0 * y1 - x1 * y0;
    a += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  a /= 2;
  return [cx / (6 * a), cy / (6 * a)];
}

/** The 7-plot Agri Estate master plan, traced from the layout drawing. */
export function MasterPlan() {
  const plots = useEstateStore((s) => s.plots);
  const plotId = useEstateStore((s) => s.plotId);
  const plans = useEstateStore((s) => s.plans);
  const selections = useEstateStore((s) => s.selections);
  const projects = useEstateStore((s) => s.projects);
  const scenario = useEstateStore((s) => s.scenario);
  const share = useEstateStore((s) => s.share);
  const setPlot = useEstateStore((s) => s.setPlot);
  const setView = useEstateStore((s) => s.setView);
  const [hover, setHover] = useState<string | null>(null);

  const mapped = plots.filter((p): p is Plot & { polygon: [number, number][] } => Boolean(p.polygon));

  const rows = useMemo(
    () =>
      plots.map((p) => {
        const sel = p.id === plotId ? selections : plans[p.id]?.selections ?? {};
        const f = computeFinance(p, projects, sel, scenario, share);
        const units = Object.values(sel).reduce((a, b) => a + b, 0);
        const avg = f.rows.slice(1).reduce((a, r) => a + r.investorProfit, 0) / 5;
        return { plot: p, c: plotCommercials(p), units, kinds: Object.keys(sel).length, projectsCost: f.projectsCost, avg };
      }),
    [plots, plotId, selections, plans, projects, scenario, share],
  );
  const totals = rows.reduce((t, r) => ({ land: t.land + r.c.total, base: t.base + r.c.base, gst: t.gst + r.c.gst, capex: t.capex + r.projectsCost, avg: t.avg + r.avg }), { land: 0, base: 0, gst: 0, capex: 0, avg: 0 });

  if (!mapped.length) {
    return <div className="grid h-full place-items-center text-sm text-ivory/70">The synced plots have no master-plan geometry.</div>;
  }

  const vb = PLAN_VIEWBOX;
  return (
    <div className="absolute inset-0 overflow-auto bg-[#22301f] pb-28 pt-20 text-ivory" data-testid="master-plan">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(184,147,90,0.16),transparent_60%)]" />
      <div className="relative mx-auto max-w-[1100px] px-5">
        <div className="mb-2 flex items-end justify-between gap-4">
          <div>
            <div className="eyebrow text-[#C9A878]">IGO Agri Techfarms · Master Plan</div>
            <h2 className="font-display text-2xl font-bold tracking-wide">Agri Estate Layout</h2>
          </div>
          <div className="num text-right text-xs text-ivory/65">
            {mapped.length} plots · {ESTATE_TOTAL_CENTS} cents · {formatNum(ESTATE_TOTAL_SQFT)} sq.ft.
            <div className="text-ivory/45">Click a plot to plan its projects</div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#C9A878]/30 bg-[#F4EFE3] p-2 shadow-2xl">
          <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} className="h-auto w-full" role="img" aria-label="Agri Estate master plan">
            <defs>
              <pattern id="mp-grid" width="19.6" height="19.6" patternUnits="userSpaceOnUse">
                <path d="M19.6 0H0V19.6" fill="none" stroke="#2F3A2B" strokeOpacity="0.06" strokeWidth="0.6" />
              </pattern>
            </defs>
            <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#mp-grid)" />
            {PLAN_ROADS.map((r, i) => (
              <polygon key={i} points={pts(r)} fill="#9C9584" stroke="#6E6757" strokeWidth={0.6} />
            ))}
            {mapped.map((p) => {
              const active = p.id === plotId;
              const isHover = hover === p.id;
              const [cx, cy] = centroid(p.polygon);
              const row = rows.find((r) => r.plot.id === p.id)!;
              return (
                <g
                  key={p.id}
                  className="cursor-pointer"
                  onMouseEnter={() => setHover(p.id)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => setPlot(p.id)}
                  onDoubleClick={() => {
                    setPlot(p.id);
                    setView('3d');
                  }}
                  data-testid={`mp-${p.id}`}
                >
                  <polygon
                    points={pts(p.polygon)}
                    fill={p.color}
                    fillOpacity={active ? 0.95 : isHover ? 0.85 : 0.7}
                    stroke={active ? '#B8935A' : '#2F3A2B'}
                    strokeWidth={active ? 4 : 1.2}
                    strokeLinejoin="round"
                  />
                  <circle cx={cx} cy={cy - 10} r={11} fill="#FFFDF6" stroke="#2F3A2B" strokeWidth={1.2} />
                  <text x={cx} y={cy - 6} textAnchor="middle" fontSize={12} fontWeight={700} fill="#2F3A2B" fontFamily="Playfair Display, serif">
                    {p.number}
                  </text>
                  <text x={cx} y={cy + 12} textAnchor="middle" fontSize={9.5} fontWeight={600} fill="#FFFDF6" style={{ paintOrder: 'stroke' }} stroke="#2F3A2B" strokeWidth={2.2}>
                    {p.cents} cents
                  </text>
                  <text x={cx} y={cy + 24} textAnchor="middle" fontSize={8.5} fill="#FFFDF6" style={{ paintOrder: 'stroke' }} stroke="#2F3A2B" strokeWidth={2}>
                    {row.units ? `${row.units} units · ${row.kinds} crops` : 'bare land'}
                  </text>
                </g>
              );
            })}
            <g>
              <circle cx={PLAN_BOREWELL[0]} cy={PLAN_BOREWELL[1]} r={5} fill="#1B4F8A" stroke="#fff" strokeWidth={1.2} />
              <text x={PLAN_BOREWELL[0] + 9} y={PLAN_BOREWELL[1] + 3} fontSize={8} fill="#1B4F8A" fontWeight={600}>
                Borewell
              </text>
            </g>
            <text x={PLAN_ENTRY[0]} y={PLAN_ENTRY[1] + 18} fontSize={9} fill="#4A4436" fontWeight={600} textAnchor="middle">
              Internal road · entry →
            </text>
            <text x={vb.x + 12} y={vb.y + vb.h - 10} fontSize={8} fill="#4A4436" opacity={0.75}>
              Schematic traced from the Agri Estate layout drawing (dimensions read as metres). Not to survey scale.
            </text>
          </svg>
        </div>

        {/* plot-wise commercial calculation, as in the quotation */}
        <div className="mt-4 overflow-hidden rounded-2xl border border-[#C9A878]/25 bg-[#2F3A2B]/80">
          <div className="flex items-baseline justify-between px-4 pt-3">
            <div className="font-display text-base font-semibold text-[#C9A878]">Plot-wise Commercial Calculation</div>
            <div className="text-[11px] text-ivory/50">₹210 / sq.ft. + 18% GST = ₹247.80 / sq.ft.</div>
          </div>
          <table className="num mt-2 w-full text-left text-[12px]">
            <thead className="text-[10px] uppercase tracking-wider text-ivory/50">
              <tr>
                <th className="px-4 py-1.5">Plot</th>
                <th className="py-1.5 text-right">Cents</th>
                <th className="py-1.5 text-right">Sq.ft.</th>
                <th className="py-1.5 text-right">Land (incl. GST)</th>
                <th className="py-1.5 text-right">Planned</th>
                <th className="py-1.5 text-right">Project capex</th>
                <th className="px-4 py-1.5 text-right">Avg profit / yr</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const active = r.plot.id === plotId;
                return (
                  <motion.tr
                    key={r.plot.id}
                    onClick={() => setPlot(r.plot.id)}
                    className={`cursor-pointer border-t border-white/5 ${active ? 'bg-[#B8935A]/20' : 'hover:bg-white/5'}`}
                    data-testid={`mp-row-${r.plot.id}`}
                  >
                    <td className="px-4 py-1.5">
                      <span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: r.plot.color }} />
                      {r.plot.label}
                    </td>
                    <td className="py-1.5 text-right">{r.plot.cents ?? '—'}</td>
                    <td className="py-1.5 text-right">{formatNum(r.plot.sqft ?? r.plot.acres * 43_560, 2)}</td>
                    <td className="py-1.5 text-right" title={`₹${formatNum(r.c.total, 2)}`}>₹{formatNum(r.c.total)}</td>
                    <td className="py-1.5 text-right">{r.units ? `${r.units} units` : '—'}</td>
                    <td className="py-1.5 text-right">{r.projectsCost ? formatINRShort(r.projectsCost) : '—'}</td>
                    <td className="px-4 py-1.5 text-right text-[#E3C98F]">{r.avg ? formatINRShort(r.avg) : '—'}</td>
                  </motion.tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-[#C9A878]/30 font-semibold">
              <tr>
                <td className="px-4 py-2 text-[#C9A878]">Total</td>
                <td className="py-2 text-right">{ESTATE_TOTAL_CENTS}</td>
                <td className="py-2 text-right">{formatNum(ESTATE_TOTAL_SQFT, 2)}</td>
                <td className="py-2 text-right" title={`Base ₹${formatNum(totals.base, 2)} + GST ₹${formatNum(totals.gst, 2)}`}>₹{formatNum(totals.land)}</td>
                <td className="py-2 text-right">{rows.reduce((a, r) => a + r.units, 0)} units</td>
                <td className="py-2 text-right">{formatINRShort(totals.capex)}</td>
                <td className="px-4 py-2 text-right text-[#E3C98F]">{formatINRShort(totals.avg)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
