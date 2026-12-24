import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { ESTATE_BOREWELL, ESTATE_BOUNDS, ESTATE_ENTRY, ESTATE_ROADS, ESTATE_TOTAL_CENTS, ESTATE_TOTAL_SQFT, plotCommercials } from '../../data/estatePlan';
import { computeFinance } from '../../engine/finance';
import { useEstateStore } from '../../store/useEstateStore';
import type { Plot } from '../../types';
import { formatINRShort, formatNum } from '../../utils/format';

/** Plan metres (y north) → SVG (y down) */
const pts = (poly: [number, number][]) => poly.map(([x, y]) => `${x},${-y}`).join(' ');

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

  const pad = 6;
  const vb = { x: ESTATE_BOUNDS.minX - pad, y: -ESTATE_BOUNDS.maxY - pad, w: ESTATE_BOUNDS.maxX - ESTATE_BOUNDS.minX + pad * 2, h: ESTATE_BOUNDS.maxY - ESTATE_BOUNDS.minY + pad * 2 };
  return (
    <div className="absolute inset-0 overflow-auto bg-[#22301f] pb-6 pt-16 lg:pb-28 lg:pt-20 text-ivory" data-testid="master-plan">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(184,147,90,0.16),transparent_60%)]" />
      <div className="relative mx-auto max-w-[1100px] px-5">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="eyebrow text-[#C9A878]">IGO Agri Techfarms · Master Plan</div>
            <h2 className="font-display text-2xl font-bold tracking-wide">Agri Estate Layout</h2>
          </div>
          <div className="num text-xs text-ivory/65 sm:text-right">
            {mapped.length} plots · {ESTATE_TOTAL_CENTS} cents · {formatNum(ESTATE_TOTAL_SQFT)} sq.ft.
            <div className="text-ivory/45">Click a plot to plan its projects</div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#C9A878]/30 bg-[#F4EFE3] p-2 shadow-2xl">
          <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} className="h-auto w-full" role="img" aria-label="Agri Estate master plan">
            <defs>
              <pattern id="mp-grid" width="5" height="5" patternUnits="userSpaceOnUse">
                <path d="M5 0H0V5" fill="none" stroke="#2F3A2B" strokeOpacity="0.06" strokeWidth="0.15" />
              </pattern>
            </defs>
            <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#mp-grid)" />
            {ESTATE_ROADS.map((r, i) => (
              <polygon key={i} points={pts(r)} fill="#9C9584" stroke="#6E6757" strokeWidth={0.15} />
            ))}
            {mapped.map((p) => {
              const active = p.id === plotId;
              const isHover = hover === p.id;
              const [cx, cyN] = centroid(p.polygon);
              const cy = -cyN;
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
                    strokeWidth={active ? 1 : 0.3}
                    strokeLinejoin="round"
                  />
                  {/* surveyed edge lengths */}
                  {p.polygon.map((a, i) => {
                    const b = p.polygon[(i + 1) % p.polygon.length];
                    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
                    if (len < 4) return null;
                    const mx = (a[0] + b[0]) / 2;
                    const my = -(a[1] + b[1]) / 2;
                    // nudge the label towards the plot centre so it sits inside the plot
                    const k = 2.2 / Math.hypot(cx - mx, cy - my || 1e-6);
                    let ang = (Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180) / Math.PI;
                    if (ang > 90) ang -= 180;
                    if (ang < -90) ang += 180;
                    const tx = mx + (cx - mx) * k;
                    const ty = my + (cy - my) * k;
                    return (
                      <text key={i} x={tx} y={ty} fontSize={1.9} fill="#2F3A2B" fillOpacity={0.85} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${ang} ${tx} ${ty})`} className="num">
                        {len.toFixed(2)} m
                      </text>
                    );
                  })}
                  <circle cx={cx} cy={cy - 2.8} r={3.1} fill="#FFFDF6" stroke="#2F3A2B" strokeWidth={0.3} />
                  <text x={cx} y={cy - 1.7} textAnchor="middle" fontSize={3.2} fontWeight={700} fill="#2F3A2B" fontFamily="Playfair Display, serif">
                    {p.number}
                  </text>
                  <text x={cx} y={cy + 3} textAnchor="middle" fontSize={2.5} fontWeight={600} fill="#FFFDF6" style={{ paintOrder: 'stroke' }} stroke="#2F3A2B" strokeWidth={0.55}>
                    {p.cents} cents
                  </text>
                  <text x={cx} y={cy + 6} textAnchor="middle" fontSize={2.1} fill="#FFFDF6" style={{ paintOrder: 'stroke' }} stroke="#2F3A2B" strokeWidth={0.5}>
                    {row.units ? `${row.units} units · ${row.kinds} crops` : 'bare land'}
                  </text>
                </g>
              );
            })}
            <g>
              <circle cx={ESTATE_BOREWELL[0]} cy={-ESTATE_BOREWELL[1]} r={1.2} fill="#1B4F8A" stroke="#fff" strokeWidth={0.3} />
              <text x={ESTATE_BOREWELL[0] + 2} y={-ESTATE_BOREWELL[1] + 0.8} fontSize={2} fill="#1B4F8A" fontWeight={600}>
                Borewell
              </text>
            </g>
            <text x={ESTATE_ENTRY.at[0]} y={-ESTATE_ENTRY.at[1] + 4} fontSize={2.3} fill="#4A4436" fontWeight={700} textAnchor="middle">
              ▲ Estate entry
            </text>
            <text x={vb.x + 3} y={vb.y + vb.h - 2.5} fontSize={2} fill="#4A4436" opacity={0.75}>
              Plot boundaries rebuilt from the dimensions on the Agri Estate layout drawing (read as metres). North is up.
            </text>
          </svg>
        </div>

        {/* plot-wise commercial calculation, as in the quotation */}
        <div className="mt-4 overflow-hidden rounded-2xl border border-[#C9A878]/25 bg-[#2F3A2B]/80">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 pt-3">
            <div className="font-display text-base font-semibold text-[#C9A878]">Plot-wise Commercial Calculation</div>
            <div className="text-[11px] text-ivory/50">₹210 / sq.ft. + 18% GST = ₹247.80 / sq.ft.</div>
          </div>
          <div className="overflow-x-auto">
          <table className="num mt-2 w-full min-w-[640px] text-left text-[12px]">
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
    </div>
  );
}
