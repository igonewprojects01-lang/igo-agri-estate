import { AnimatePresence, motion } from 'framer-motion';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ESTATE_TOTAL_CENTS, ESTATE_TOTAL_SQFT, plotCommercials } from '../data/estatePlan';
import { SCENARIOS, SHARE_MODELS } from '../data/projectsData';
import { computeFinance } from '../engine/finance';
import { useEstateStore } from '../store/useEstateStore';
import { formatINRShort, formatMonths, formatNum, formatPct } from '../utils/format';
import { ESTATE_EXT, SCENE_PER_FT as S, useEstatePlacements, type TourShot } from './canvas/estateGeometry';

const Estate3D = lazy(() => import('./canvas/Estate3D'));
const SLIDE_MS = 9000;

interface Slide {
  key: string;
  shot: TourShot;
  eyebrow: string;
  title: string;
  subtitle?: string;
  stats: [string, string][];
  chips?: { name: string; color: string; qty: number }[];
}

export function Presentation() {
  const presenting = useEstateStore((s) => s.presenting);
  const setPresenting = useEstateStore((s) => s.setPresenting);
  const projects = useEstateStore((s) => s.projects);
  const scenario = useEstateStore((s) => s.scenario);
  const share = useEstateStore((s) => s.share);
  const time = useEstateStore((s) => s.timeOfDay);
  const setTime = useEstateStore((s) => s.setTimeOfDay);
  const placements = useEstatePlacements();
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);

  const slides = useMemo<Slide[]>(() => {
    const byId = new Map(projects.map((p) => [p.id, p]));
    let land = 0;
    let capex = 0;
    let avg = 0;
    let units = 0;
    const plotSlides: Slide[] = placements.map(({ plot, layout, pos }, k) => {
      const counts = new Map<string, number>();
      for (const u of layout.placed) counts.set(u.projectId, (counts.get(u.projectId) ?? 0) + 1);
      const sel = Object.fromEntries(counts);
      const f = computeFinance(plot, projects, sel, scenario, share);
      const c = plotCommercials(plot);
      const a = f.rows.slice(1).reduce((s, r) => s + r.investorProfit, 0) / 5;
      land += c.total;
      capex += f.projectsCost;
      avg += a;
      units += layout.placed.length;
      const size = Math.max(layout.site.widthFt, layout.site.depthFt) * S;
      return {
        key: plot.id,
        shot: { target: [pos[0], 0.4, pos[1]], distance: size * 1.15 + 5, pitch: 30, yaw: -40 + k * 23, drift: 2.6 },
        eyebrow: `Plot ${plot.number} · ${plot.cents} cents · ${formatNum(layout.site.totalSqft)} sq.ft.`,
        title: counts.size ? [...counts.keys()].map((id) => byId.get(id)?.name.replace(/\s*\(.*\)/, '') ?? id).slice(0, 3).join(' · ') : 'Bare land, ready to plan',
        subtitle: `${layout.site.edges.length}-sided plot on the surveyed boundary · ${formatPct(layout.utilizationPct)} of the land in use`,
        stats: [
          ['Land (incl. GST)', formatINRShort(c.total)],
          ['Project capex', formatINRShort(f.projectsCost)],
          ['Avg profit / yr', formatINRShort(a)],
          ['Payback (projects)', formatMonths(f.paybackMonthsProjects)],
        ],
        chips: [...counts.entries()].map(([id, qty]) => ({ name: byId.get(id)?.name ?? id, color: byId.get(id)?.accent ?? '#888', qty })),
      };
    });
    const total = land + capex;
    return [
      {
        key: 'cover',
        shot: { target: [0, 0, 0], distance: ESTATE_EXT * 0.95, pitch: 36, yaw: -25, drift: 1.6 },
        eyebrow: 'IGO Agri Techfarms · Investor Presentation',
        title: 'IGO Agri Estate',
        subtitle: `${placements.length} registered plots · ${ESTATE_TOTAL_CENTS} cents · ${formatNum(ESTATE_TOTAL_SQFT)} sq.ft. of managed agri-land`,
        stats: [
          ['Plots', String(placements.length)],
          ['Land area', `${ESTATE_TOTAL_CENTS} cents`],
          ['Land rate', '₹247.80 / sq.ft.'],
          ['Projects planned', `${units} units`],
        ],
      },
      ...plotSlides,
      {
        key: 'summary',
        shot: { target: [0, 0, 0], distance: ESTATE_EXT * 1.05, pitch: 52, yaw: 35, drift: 1.4 },
        eyebrow: `Estate summary · ${SCENARIOS[scenario].label} · ${SHARE_MODELS[share].label}`,
        title: 'One estate. Seven income streams.',
        subtitle: 'Land in your name, projects run by IGO with buy-back and AMC.',
        stats: [
          ['Total land', formatINRShort(land)],
          ['Project capex', formatINRShort(capex)],
          ['Total investment', formatINRShort(total)],
          ['Avg investor profit / yr', formatINRShort(avg)],
        ],
      },
    ];
  }, [placements, projects, scenario, share]);

  const n = slides.length;
  const go = useCallback((d: number) => setI((v) => (v + d + n) % n), [n]);
  const exit = useCallback(() => {
    setPresenting(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, [setPresenting]);

  useEffect(() => {
    if (!presenting) return;
    setI(0);
    setPlaying(true);
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, [presenting]);

  useEffect(() => {
    if (!presenting || !playing) return;
    const t = setTimeout(() => (i === n - 1 ? setPlaying(false) : go(1)), SLIDE_MS);
    return () => clearTimeout(t);
  }, [presenting, playing, i, n, go]);

  useEffect(() => {
    if (!presenting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exit();
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') go(1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(-1);
      else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    const onFs = () => {
      if (!document.fullscreenElement) return;
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, [presenting, go, exit]);

  if (!presenting) return null;
  const s = slides[Math.min(i, n - 1)];

  return (
    <div className="fixed inset-0 z-[90] bg-black text-ivory" data-testid="presentation">
      <Suspense fallback={<div className="grid h-full place-items-center text-sm text-ivory/60">Preparing the estate…</div>}>
        <Estate3D shot={s.shot} labels={s.key === 'cover' || s.key === 'summary'} />
      </Suspense>

      {/* letterbox */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[9vh] bg-gradient-to-b from-black/80 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[38vh] bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

      {/* header */}
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-8 pt-5">
        <div className="flex items-center gap-3">
          <div className="h-10 w-[100px] overflow-hidden rounded-lg bg-white ring-2 ring-gold-500/70">
            <img src={`${import.meta.env.BASE_URL}igo-logo.jpeg`} alt="IGO Group" className="h-full w-full object-cover" />
          </div>
          <div className="leading-tight">
            <div className="font-display text-lg font-bold tracking-wide">
              IGO <span className="text-gold-400">Agri Estate</span>
            </div>
            <div className="text-[10px] uppercase tracking-[0.25em] text-ivory/55">Investor presentation</div>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-2xl bg-black/40 p-1 text-[11px] backdrop-blur">
          {(['morning', 'noon', 'golden'] as const).map((t) => (
            <button key={t} onClick={() => setTime(t)} className={`rounded-xl px-2.5 py-1 ${time === t ? 'bg-gold-500 text-forest-950' : 'text-ivory/70 hover:text-ivory'}`}>
              {t === 'noon' ? 'Midday' : t === 'golden' ? 'Golden hour' : 'Morning'}
            </button>
          ))}
          <button onClick={exit} className="ml-1 rounded-xl px-3 py-1 font-semibold text-ivory/80 hover:bg-white/10" data-testid="present-exit">
            Exit ✕
          </button>
        </div>
      </div>

      {/* caption */}
      <div className="absolute inset-x-0 bottom-0 px-8 pb-6 md:px-12">
        <AnimatePresence mode="wait">
          <motion.div key={s.key} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="max-w-5xl">
            <div className="eyebrow text-gold-400">{s.eyebrow}</div>
            <h1 className="mt-1 font-display text-3xl font-bold leading-tight md:text-5xl" data-testid="present-title">
              {s.title}
            </h1>
            {s.subtitle && <p className="mt-2 max-w-3xl text-sm text-ivory/75 md:text-base">{s.subtitle}</p>}
            {s.chips && s.chips.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {s.chips.map((c) => (
                  <span key={c.name} className="num inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] backdrop-blur">
                    <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                    {c.name} ×{c.qty}
                  </span>
                ))}
              </div>
            )}
            <div className="mt-4 grid max-w-4xl grid-cols-2 gap-2 md:grid-cols-4">
              {s.stats.map(([k, v], j) => (
                <motion.div key={k} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + j * 0.08 }} className="rounded-2xl border border-white/10 bg-white/[0.07] px-4 py-3 backdrop-blur-md">
                  <div className="text-[10px] uppercase tracking-wider text-ivory/55">{k}</div>
                  <div className="num mt-0.5 text-xl font-semibold text-gold-300">{v}</div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>

        {/* progress + controls */}
        <div className="mt-5 flex items-center gap-4">
          <div className="flex flex-1 gap-1.5">
            {slides.map((sl, j) => (
              <button key={sl.key} onClick={() => setI(j)} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15" aria-label={`Go to slide ${j + 1}`}>
                {j < i && <div className="h-full w-full bg-gold-400" />}
                {j === i && (
                  <motion.div key={`${i}-${playing}`} className="h-full bg-gold-400" initial={{ width: playing ? '0%' : '100%' }} animate={{ width: '100%' }} transition={{ duration: playing ? SLIDE_MS / 1000 : 0, ease: 'linear' }} />
                )}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 text-sm">
            <button onClick={() => go(-1)} className="rounded-xl px-3 py-1.5 hover:bg-white/10" aria-label="Previous">
              ‹
            </button>
            <button onClick={() => setPlaying((p) => !p)} className="rounded-xl bg-gold-500 px-3.5 py-1.5 font-semibold text-forest-950" data-testid="present-play">
              {playing ? 'Pause' : 'Play'}
            </button>
            <button onClick={() => go(1)} className="rounded-xl px-3 py-1.5 hover:bg-white/10" aria-label="Next" data-testid="present-next">
              ›
            </button>
            <span className="num ml-2 text-xs text-ivory/55">
              {i + 1} / {n}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
