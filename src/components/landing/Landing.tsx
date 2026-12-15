import { motion } from 'framer-motion';
import { Component, lazy, Suspense, useMemo, useRef, type ReactNode } from 'react';
import { ESTATE_PLOTS, ESTATE_TOTAL_CENTS, ESTATE_TOTAL_SQFT, GST_PCT, RATE_PER_SQFT, RATE_WITH_GST, plotCommercials } from '../../data/estatePlan';
import { SHARE_MODELS } from '../../data/projectsData';
import { projectMetrics } from '../../engine/finance';
import { useEstateStore } from '../../store/useEstateStore';
import type { Plot, Project, ViewMode } from '../../types';
import { formatINR, formatMonths, formatNum } from '../../utils/format';
import { ESTATE_EXT } from '../canvas/estateGeometry';

const Estate3D = lazy(() => import('../canvas/Estate3D'));

const HERO_SHOT = { target: [0, 0, 0] as [number, number, number], distance: ESTATE_EXT * 0.92, pitch: 33, yaw: -28, drift: 1.3 };
/** Phones: the 3D sits in the top half above the text, so pull back to fit the narrow width and look down more. */
const HERO_SHOT_PHONE = { target: [0, 0, 0] as [number, number, number], distance: ESTATE_EXT * 1.25, pitch: 48, yaw: -28, drift: 1.3 };

class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Plot outline as an SVG path, fitted into a w×h box (north up). */
function plotPath(poly: [number, number][], w: number, h: number, pad = 6) {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (y1 - y0));
  const ox = (w - (x1 - x0) * s) / 2;
  const oy = (h - (y1 - y0) * s) / 2;
  return poly.map(([x, y], i) => `${i ? 'L' : 'M'}${(ox + (x - x0) * s).toFixed(1)},${(oy + (y1 - y) * s).toFixed(1)}`).join('') + 'Z';
}

/** Whole estate, every plot in place. */
function EstateMini({ active }: { active?: string }) {
  const all = ESTATE_PLOTS.flatMap((p) => p.polygon ?? []);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const W = 320;
  const H = 150;
  const s = Math.min((W - 12) / (x1 - x0), (H - 12) / (y1 - y0));
  const ox = (W - (x1 - x0) * s) / 2;
  const oy = (H - (y1 - y0) * s) / 2;
  const pt = (x: number, y: number) => `${(ox + (x - x0) * s).toFixed(1)},${(oy + (y1 - y) * s).toFixed(1)}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" aria-hidden>
      {ESTATE_PLOTS.map((p) => {
        const poly = p.polygon ?? [];
        const c = poly.reduce((a, [x, y]) => [a[0] + x / poly.length, a[1] + y / poly.length], [0, 0]);
        const [cx, cy] = pt(c[0], c[1]).split(',').map(Number);
        return (
          <g key={p.id}>
            <polygon points={poly.map(([x, y]) => pt(x, y)).join(' ')} fill={p.color} fillOpacity={active && active !== p.id ? 0.35 : 0.9} stroke="#F6F2E8" strokeWidth={1.4} />
            <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#161D14">
              {p.number}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Arrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

const CAT_ORDER = ['Polyhouse', 'Open Cultivation', 'Livestock & Units', 'Aquaculture'];

const STEPS: { title: string; text: string; icon: ReactNode }[] = [
  {
    title: 'Choose your plot',
    text: 'Seven surveyed plots from 22 to 36 cents. Each one is drawn to its real boundary, with 12% kept for the farm road, borewell line and utilities.',
    icon: <path d="M4 7l5-3 6 3 5-3v13l-5 3-6-3-5 3zM9 4v13M15 7v13" />,
  },
  {
    title: 'Add projects that fit',
    text: 'Pick from IGO projects with ROI documents. The planner places each unit on the plot and stops you when the land is full.',
    icon: null,
  },
  {
    title: 'Take home the proposal',
    text: 'See land cost, project cost, payback and 5-year wealth for your choice, then download the investor proposal PDF.',
    icon: <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />,
  },
];

export function Landing() {
  const projects = useEstateStore((s) => s.projects);
  const setPage = useEstateStore((s) => s.setPage);
  const setPlot = useEstateStore((s) => s.setPlot);
  const setView = useEstateStore((s) => s.setView);
  const setPresenting = useEstateStore((s) => s.setPresenting);
  const plans = useEstateStore((s) => s.plans);
  const presenting = useEstateStore((s) => s.presenting);
  const narrow = typeof window !== 'undefined' && window.innerWidth < 768;
  const scroller = useRef<HTMLDivElement>(null);

  const open = (plotId?: string, view: ViewMode = 'plan') => {
    if (plotId) setPlot(plotId);
    setView(view);
    setPage('app');
  };
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const cats = useMemo(() => {
    const groups = new Map<string, { p: Project; roi: number; payback: number | null; profit: number }[]>();
    for (const p of projects) {
      const m = projectMetrics(p, 'base', 'self');
      const list = groups.get(p.category) ?? [];
      list.push({ p, roi: m.roiPct, payback: m.paybackMonths, profit: m.avgInvestor });
      groups.set(p.category, list);
    }
    return [...groups.entries()]
      .sort((a, b) => (CAT_ORDER.indexOf(a[0]) + 99) % 99 - ((CAT_ORDER.indexOf(b[0]) + 99) % 99))
      .map(([name, list]) => ({ name, count: list.length, top: list.sort((a, b) => b.roi - a.roi).slice(0, 4) }));
  }, [projects]);
  const maxRoi = Math.max(...cats.flatMap((c) => c.top.map((t) => t.roi)), 1);

  const plotId = useEstateStore((s) => s.plotId);
  const selections = useEstateStore((s) => s.selections);
  const planned = (p: Plot) => Object.values((p.id === plotId ? selections : plans[p.id]?.selections) ?? {}).reduce((a, b) => a + b, 0);

  const stats = [
    { v: String(ESTATE_PLOTS.length), l: 'registered plots' },
    { v: String(ESTATE_TOTAL_CENTS), l: 'cents in all' },
    { v: formatNum(ESTATE_TOTAL_SQFT), l: 'sq.ft. of farmland' },
    { v: `₹${RATE_WITH_GST.toFixed(2)}`, l: `per sq.ft. incl. ${GST_PCT}% GST` },
    { v: String(projects.length), l: 'projects to choose from' },
  ];

  return (
    <div ref={scroller} className="h-full overflow-y-auto overflow-x-clip bg-ivory text-forest-950" data-testid="landing">
      {/* ── nav ── */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-forest-950/85 text-ivory backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1240px] items-center gap-4 px-4 py-3 sm:px-6">
          <button onClick={() => scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })} className="flex items-center gap-3" aria-label="Back to top">
            <span className="h-10 w-[100px] overflow-hidden rounded-lg bg-white ring-2 ring-gold-500/70">
              <img src={`${import.meta.env.BASE_URL}igo-logo.jpeg`} alt="IGO Group logo" className="h-full w-full object-cover" style={{ objectPosition: '50% 52%' }} />
            </span>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block font-display text-lg font-bold">
                IGO <span className="text-gold-400">Agri Estate</span>
              </span>
              <span className="block text-xs text-ivory/60">IGO Agri Techfarms</span>
            </span>
          </button>
          <nav className="ml-auto hidden items-center gap-1 md:flex">
            {[
              ['plots', 'Plots'],
              ['projects', 'Projects'],
              ['how', 'How it works'],
              ['models', 'Ownership'],
            ].map(([id, l]) => (
              <button key={id} onClick={() => jump(id)} className="rounded-lg px-3 py-2 text-sm text-ivory/75 transition hover:bg-white/5 hover:text-ivory">
                {l}
              </button>
            ))}
          </nav>
          <button onClick={() => open()} className="btn-gold ml-auto md:ml-2" data-testid="open-configurator">
            Plan your plot <Arrow />
          </button>
        </div>
      </header>

      {/* ── hero ── */}
      <section className="relative isolate overflow-hidden bg-forest-950 text-ivory">
        <div className="absolute inset-x-0 top-0 -z-10 h-[56svh] bg-[linear-gradient(180deg,#9DB8C9_0%,#C9D6BE_55%,#7E9363_100%)] md:inset-0 md:h-auto">
          {!presenting && (
            <Quiet>
              <Suspense fallback={null}>
                <Estate3D shot={narrow ? HERO_SHOT_PHONE : HERO_SHOT} labels={false} />
              </Suspense>
            </Quiet>
          )}
        </div>
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(22,29,20,0.92)_0%,rgba(22,29,20,0.72)_38%,rgba(22,29,20,0.12)_70%,rgba(22,29,20,0)_100%)] max-md:bg-[linear-gradient(180deg,rgba(22,29,20,0.15)_0%,rgba(22,29,20,0.85)_55%,rgba(22,29,20,0.95)_100%)]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-forest-950 to-transparent" />

        <div className="mx-auto flex min-h-[calc(100svh-66px)] max-w-[1240px] flex-col justify-end px-4 pb-8 pt-[38vh] sm:px-6 md:justify-center md:pt-16">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} className="max-w-[560px]">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-gold-500/40 bg-forest-950/50 px-3 py-1 text-sm text-gold-300">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-400" /> 7 plots · registered in your name
            </p>
            <h1 className="font-display text-[clamp(34px,5vw,54px)] font-bold leading-[1.05]">Farmland you own, with a working farm on it.</h1>
            <p className="mt-5 max-w-[52ch] text-[17px] leading-relaxed text-ivory/80">
              Choose a plot in the IGO Agri Estate, add projects from IGO&rsquo;s ROI-backed list, and see the layout, cost and returns before you invest. IGO can build and run the farm for you.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button onClick={() => open()} className="btn-gold min-h-[48px] px-6 text-base">
                Plan your plot <Arrow />
              </button>
              <button onClick={() => setPresenting(true)} className="btn-ghost min-h-[48px] px-5 text-base">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M8 5v14l11-7z" />
                </svg>
                Watch the estate tour
              </button>
            </div>
          </motion.div>

          <div className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-3 lg:grid-cols-5">
            {stats.map((s, i) => (
              <div key={s.l} className={`bg-forest-950/80 px-4 py-4 backdrop-blur ${i === 4 ? 'col-span-2 sm:col-span-1' : ''}`}>
                <div className="num font-display text-[26px] font-bold leading-none text-gold-300">{s.v}</div>
                <div className="mt-1.5 text-[13px] text-ivory/65">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── plots ── */}
      <section id="plots" className="scroll-mt-20 px-4 py-16 sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1240px]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-[620px]">
              <h2 className="font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.08]">Seven plots, each drawn to its surveyed shape.</h2>
              <p className="mt-3 text-[16px] leading-relaxed text-forest-900/70">
                Land is priced at ₹{RATE_PER_SQFT} per sq.ft. plus {GST_PCT}% GST, as in the Agri Estate quotation. Every plot starts as bare land, ready for the projects you choose.
              </p>
            </div>
            <button onClick={() => open(undefined, 'plan')} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-forest-900/15 bg-white px-4 text-sm font-semibold text-forest-900 transition hover:border-forest-900/30">
              See the master plan <Arrow />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ESTATE_PLOTS.map((p, i) => {
              const c = plotCommercials(p);
              const n = planned(p);
              return (
                <motion.button
                  key={p.id}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.45, delay: i * 0.04 }}
                  onClick={() => open(p.id, '3d')}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-forest-900/10 bg-white text-left shadow-[0_1px_0_rgba(22,29,20,0.04),0_12px_30px_-18px_rgba(22,29,20,0.35)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-18px_rgba(22,29,20,0.45)]"
                  data-testid={`landing-plot-${p.id}`}
                >
                  <div className="relative h-[150px] bg-[#EEF0E6]">
                    <svg viewBox="0 0 300 150" className="h-full w-full" aria-hidden>
                      <path d={plotPath(p.polygon ?? [], 300, 150, 18)} fill={p.color} fillOpacity="0.85" stroke="#2A3526" strokeWidth="1.6" />
                    </svg>
                    <span className="absolute left-3 top-3 rounded-full bg-forest-950 px-2.5 py-1 text-xs font-semibold text-ivory">Plot {p.number}</span>
                    {n > 0 && <span className="absolute right-3 top-3 rounded-full bg-gold-400 px-2.5 py-1 text-xs font-semibold text-forest-950">{n} unit{n > 1 ? 's' : ''} planned</span>}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-2xl font-bold">{p.cents} cents</span>
                      <span className="num text-sm text-forest-900/60">{formatNum(p.sqft ?? 0)} sq.ft.</span>
                    </div>
                    <div className="num mt-1 text-[15px] font-semibold text-forest-700">{formatINR(c.total)}</div>
                    <div className="text-[13px] text-forest-900/55">land incl. GST</div>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-forest-900 group-hover:text-forest-700">
                      Plan this plot <Arrow />
                    </span>
                  </div>
                </motion.button>
              );
            })}
            <button
              onClick={() => open(undefined, 'estate3d')}
              className="flex flex-col overflow-hidden rounded-2xl bg-forest-900 text-left text-ivory shadow-[0_12px_30px_-18px_rgba(22,29,20,0.6)] transition hover:-translate-y-0.5"
            >
              <div className="h-[150px] bg-forest-950/60 p-2">
                <EstateMini />
              </div>
              <div className="flex flex-1 flex-col p-4">
                <span className="font-display text-2xl font-bold">The whole estate</span>
                <span className="mt-1 text-[14px] text-ivory/70">Internal roads, the entrance arch and the shared borewell, in 3D.</span>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-300">
                  Explore in 3D <Arrow />
                </span>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* ── projects ── */}
      <section id="projects" className="scroll-mt-20 bg-forest-900 px-4 py-16 text-ivory sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1240px]">
          <div className="max-w-[680px]">
            <h2 className="font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.08]">{projects.length} farm projects, costed by IGO.</h2>
            <p className="mt-3 text-[16px] leading-relaxed text-ivory/70">
              The highest returns in each group are shown below, as average yearly profit on project cost over five years. Costs and profits come from IGO&rsquo;s project list and ROI documents.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2">
            {cats.map((c) => (
              <div key={c.name} className="rounded-2xl border border-white/10 bg-forest-950/40 p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-xl font-bold">{c.name}</h3>
                  <span className="text-sm text-ivory/55">{c.count} projects</span>
                </div>
                <ul className="mt-4 space-y-3">
                  {c.top.map(({ p, roi, payback }) => (
                    <li key={p.id}>
                      <div className="flex items-baseline justify-between gap-3 text-[15px]">
                        <span className="truncate font-medium">{p.name}</span>
                        <span className="num shrink-0 font-semibold text-gold-300">{Math.round(roi)}% / yr</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-r from-gold-500 to-gold-300"
                          initial={{ width: 0 }}
                          whileInView={{ width: `${Math.max(4, (roi / maxRoi) * 100)}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.8, ease: 'easeOut' }}
                        />
                      </div>
                      <div className="num mt-1 text-[13px] text-ivory/55">
                        Cost {formatINR(p.cost)}
                        {p.exGst ? ' excl. GST' : ''} · payback {formatMonths(payback)}
                        {p.areaModule ? ' · per 5-cent module' : ''}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-8">
            <button onClick={() => open()} className="btn-gold min-h-[48px] px-6 text-base">
              Browse all {projects.length} projects <Arrow />
            </button>
          </div>
        </div>
      </section>

      {/* ── how it works ── */}
      <section id="how" className="scroll-mt-20 px-4 py-16 sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1240px]">
          <h2 className="max-w-[620px] font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.08]">From bare land to a proposal in three steps.</h2>
          <div className="relative mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="absolute left-[16%] right-[16%] top-8 hidden h-px bg-gradient-to-r from-gold-500/0 via-gold-500/60 to-gold-500/0 md:block" />
            {STEPS.map((s, i) => (
              <div key={s.title} className="relative rounded-2xl border border-forest-900/10 bg-white p-6">
                <span className="grid h-16 w-16 place-items-center rounded-2xl bg-forest-900 text-gold-300 shadow-[0_10px_24px_-12px_rgba(22,29,20,0.7)]">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    {i === 1 ? (
                      <>
                        <rect x="3" y="3" width="8" height="8" rx="1.5" />
                        <rect x="13" y="3" width="8" height="8" rx="1.5" />
                        <rect x="3" y="13" width="8" height="8" rx="1.5" />
                        <path d="M17 14v6M14 17h6" />
                      </>
                    ) : (
                      s.icon
                    )}
                  </svg>
                </span>
                <h3 className="mt-5 font-display text-xl font-bold">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-forest-900/70">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── ownership models ── */}
      <section id="models" className="scroll-mt-20 bg-[#E9E4D6] px-4 py-16 sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1240px]">
          <div className="max-w-[640px]">
            <h2 className="font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.08]">Run it yourself, or let IGO run it.</h2>
            <p className="mt-3 text-[16px] leading-relaxed text-forest-900/70">The land stays registered in your name under every model. Only the share of net profit changes.</p>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            {Object.values(SHARE_MODELS).map((m, i) => (
              <div key={m.label} className={`rounded-2xl p-6 ${i === 1 ? 'bg-forest-900 text-ivory' : 'border border-forest-900/10 bg-white'}`}>
                <div className={`text-sm font-semibold ${i === 1 ? 'text-gold-300' : 'text-forest-700'}`}>{m.label}</div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="num font-display text-[44px] font-bold leading-none">{m.investorPct}%</span>
                  <span className={i === 1 ? 'text-ivory/60' : 'text-forest-900/55'}>of net profit to you</span>
                </div>
                <div className={`mt-4 h-2 overflow-hidden rounded-full ${i === 1 ? 'bg-white/10' : 'bg-forest-900/10'}`}>
                  <div className="h-full rounded-full bg-gradient-to-r from-gold-500 to-gold-400" style={{ width: `${m.investorPct}%` }} />
                </div>
                <p className={`mt-4 text-[15px] leading-relaxed ${i === 1 ? 'text-ivory/75' : 'text-forest-900/70'}`}>{m.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── closing call ── */}
      <section className="relative overflow-hidden bg-forest-950 px-4 py-16 text-ivory sm:px-6 md:py-20">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-gold-500/15 blur-3xl" />
        <div className="mx-auto grid max-w-[1240px] items-center gap-8 md:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 className="font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.08]">Start with a plot and see what it can earn.</h2>
            <p className="mt-3 max-w-[52ch] text-[16px] leading-relaxed text-ivory/70">Your plan is worked out live: land cost, project cost, payback, 5-year cashflow and land appreciation, ready to download as a proposal.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button onClick={() => open()} className="btn-gold min-h-[48px] px-6 text-base">
                Open the planner <Arrow />
              </button>
              <button onClick={() => setPresenting(true)} className="btn-ghost min-h-[48px] px-5 text-base">
                Watch the estate tour
              </button>
            </div>
          </div>
          <div className="aspect-[16/8] rounded-2xl border border-white/10 bg-forest-900/70 p-3">
            <EstateMini />
          </div>
        </div>
      </section>

      <footer className="bg-forest-950 px-4 pb-10 text-ivory/55 sm:px-6">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-[13px]">
          <span>IGO Agri Techfarms · IGO Group of Companies</span>
          <span>Project figures from IGO ROI documents. Land at ₹{RATE_PER_SQFT}/sq.ft. + {GST_PCT}% GST per the Agri Estate quotation.</span>
        </div>
      </footer>
    </div>
  );
}
