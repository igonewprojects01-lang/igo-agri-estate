import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo } from 'react';
import { SCENARIOS, SHARE_MODELS } from '../../data/projectsData';
import { projectMetrics, projectPnl } from '../../engine/finance';
import { useProjectMap } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import { formatINR, formatINRShort, formatMonths, formatNum, formatPct } from '../../utils/format';
import { ProjectMedia } from '../ProjectMedia';
import { IconExternal, IconFolder, IconSheet, IconX } from '../icons';

/** Two-part ring: building the unit, and its first running costs. */
function Ring({ pct }: { pct: number }) {
  const c = 2 * Math.PI * 49;
  const gap = pct > 0 && pct < 100 ? 3 : 0;
  return (
    <svg viewBox="0 0 130 130" className="h-[130px] w-full" aria-hidden>
      <g fill="none" strokeWidth="22" transform="rotate(-90 65 65)">
        <circle cx="65" cy="65" r="49" stroke="#11523F" strokeDasharray={`${Math.max(0, (c * pct) / 100 - gap)} ${c}`} />
        <circle cx="65" cy="65" r="49" stroke="#D4AF37" strokeDasharray={`${Math.max(0, (c * (100 - pct)) / 100 - gap)} ${c}`} strokeDashoffset={-(c * pct) / 100} />
      </g>
    </svg>
  );
}

export function RoiDrawer() {
  const id = useEstateStore((s) => s.drawerProjectId);
  const close = useEstateStore((s) => s.openDrawer);
  const scenario = useEstateStore((s) => s.scenario);
  const share = useEstateStore((s) => s.share);
  const map = useProjectMap();
  const p = id ? map.get(id) : undefined;

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); // tells the full view behind it to stay open
      close(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id, close]);

  const data = useMemo(() => {
    if (!p) return null;
    const pnl = projectPnl(p, scenario, share);
    const m = projectMetrics(p, scenario, share);
    const capex = (p.cost * p.capexPct) / 100;
    return { pnl, m, capex, opex: p.cost - capex };
  }, [p, scenario, share]);

  const links = p
    ? [
        { label: 'ROI Document', url: p.roiSheetUrl, icon: IconSheet },
        { label: 'Project List Sheet', url: p.driveDocsUrl, icon: IconFolder },
      ]
    : [];

  return (
    <AnimatePresence>
      {p && data && (
        <motion.div className="fixed inset-0 z-[90] flex justify-end bg-forest-950/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => close(null)}>
          <motion.aside
            role="dialog"
            aria-label={`${p.name} ROI sheet`}
            data-testid="roi-drawer"
            className="h-full w-full max-w-[600px] overflow-y-auto bg-ivory shadow-2xl"
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-forest-900 px-6 py-5 text-ivory">
              <div className="flex items-start justify-between">
                <div>
                  <div className="eyebrow text-gold-400">{p.category} · ROI Sheet</div>
                  <h2 className="font-display text-2xl font-bold">{p.name}</h2>
                  <div className="num mt-1 text-xs text-ivory/60">
                    {formatNum(p.widthFt * p.depthFt)} sq.ft.{p.areaModule ? ` (${formatNum((p.widthFt * p.depthFt) / 435.6)}-cent module)` : ''} · {SCENARIOS[scenario].label} · {SHARE_MODELS[share].label}
                  </div>
                </div>
                <button onClick={() => close(null)} className="rounded-lg p-1.5 hover:bg-white/10" aria-label="Close">
                  <IconX />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                {[
                  [p.exGst ? 'Cost + GST' : 'Cost', formatINR(p.cost)],
                  ['Profit a year', formatINR(data.m.avgInvestor)],
                  ['Payback', formatMonths(data.m.paybackMonths)],
                  ['Return a year', formatPct(data.m.roiPct)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-white/[0.07] px-2 py-2">
                    <div className="text-xs text-ivory/75">{k}</div>
                    <div className="num text-[13px] font-semibold text-gold-400">{v}</div>
                  </div>
                ))}
              </div>
            </div>

            <ProjectMedia key={p.id} project={p} className="aspect-video" />
            <div className="space-y-5 p-6">
              <p className="text-sm leading-relaxed text-forest-900/75">{p.description}</p>
              <div className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${p.fromSheet ? 'bg-forest-900/[0.05] text-forest-900/70' : 'bg-gold-500/10 text-forest-900/80 ring-1 ring-gold-500/30'}`}>{p.sourceNote}</div>

              <div>
                <div className="eyebrow mb-2 text-gold-600">Year 1–5 P&amp;L</div>
                <div className="overflow-x-auto rounded-2xl border border-forest-900/10 bg-white">
                  <table className="num w-full text-right text-[13px]">
                    <thead className="bg-forest-900/[0.04] text-xs text-forest-900/75">
                      <tr>
                        <th className="px-3 py-2 text-left">Line item</th>
                        {data.pnl.map((r) => (
                          <th key={r.year} className="px-2 py-2">
                            Y{r.year}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(
                        [
                          ['Revenue', 'revenue', ''],
                          ['Operating cost', 'opex', 'text-forest-900/55'],
                          ['Net profit', 'netProfit', 'font-semibold'],
                          [`IGO share (${100 - SHARE_MODELS[share].investorPct}%)`, 'igoShare', 'text-forest-900/55'],
                          ['Investor profit', 'investorProfit', 'font-semibold text-forest-700'],
                          ['Cumulative', 'cumulative', 'font-medium'],
                        ] as const
                      ).map(([label, key, cls]) => (
                        <tr key={key} className="border-t border-forest-900/[0.06]">
                          <td className={`px-3 py-1.5 text-left ${cls}`}>{label}</td>
                          {data.pnl.map((r) => (
                            <td key={r.year} className={`px-2 py-1.5 ${cls}`} title={formatINR(r[key])}>
                              {formatINRShort(r[key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-1.5 text-xs text-forest-900/70">Revenue and operating cost are derived from net profit using a {Math.round(p.opexRatioPct)}% operating-cost ratio.</p>
              </div>

              <div className="grid grid-cols-[150px_1fr] items-center gap-4 rounded-2xl border border-forest-900/10 bg-white p-4">
                <Ring pct={p.capexPct} />
                <div className="space-y-2 text-sm">
                  <div className="eyebrow text-gold-600">CapEx / OpEx split</div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-forest-700" /> CapEx ({p.capexPct}%)<span className="num ml-auto font-semibold">{formatINR(data.capex)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-gold-500" /> Initial OpEx / WC<span className="num ml-auto font-semibold">{formatINR(data.opex)}</span>
                  </div>
                </div>
              </div>

              <div>
                <div className="eyebrow mb-2 text-gold-600">Documents</div>
                <div className="grid grid-cols-2 gap-2">
                  {links.map(({ label, url, icon: Icon }) =>
                    url ? (
                      <a key={label} href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-xl border border-forest-900/10 bg-white px-3 py-2.5 text-sm font-medium transition hover:border-gold-500 hover:shadow-glass">
                        <Icon /> {label}
                        <IconExternal className="ml-auto text-forest-900/40" width={14} height={14} />
                      </a>
                    ) : (
                      <div key={label} className="flex items-center gap-2 rounded-xl border border-dashed border-forest-900/15 px-3 py-2.5 text-sm text-forest-900/40">
                        <Icon /> {label} · add link in sheet
                      </div>
                    ),
                  )}
                </div>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
