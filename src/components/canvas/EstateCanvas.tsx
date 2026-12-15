import { AnimatePresence, motion } from 'framer-motion';
import { Component, lazy, Suspense, type ReactNode } from 'react';
import { useLayout, usePlot } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { ViewMode } from '../../types';
import { formatNum, formatPct } from '../../utils/format';
import { AnimatedNumber } from '../AnimatedNumber';
import { IconCube, IconExpand, IconGrid, IconHeat, IconShrink } from '../icons';
import { enterFullscreen, exitFullscreen } from '../../utils/fullscreen';
import { MasterPlan } from './MasterPlan';
import { HEAT_GRADIENT, Plan2D } from './Plan2D';

const Scene3D = lazy(() => import('./Scene3D'));
const Estate3D = lazy(() => import('./Estate3D'));

function LookControls() {
  const time = useEstateStore((s) => s.timeOfDay);
  const setTime = useEstateStore((s) => s.setTimeOfDay);
  const quality = useEstateStore((s) => s.quality);
  const setQuality = useEstateStore((s) => s.setQuality);
  const opts: { k: 'morning' | 'noon' | 'golden'; l: string }[] = [
    { k: 'morning', l: 'Morning' },
    { k: 'noon', l: 'Midday' },
    { k: 'golden', l: 'Golden hour' },
  ];
  return (
    <div className="glass-dark pointer-events-auto flex items-center gap-1 rounded-2xl p-1 text-[11px] shadow-xl">
      {opts.map((o) => (
        <button key={o.k} onClick={() => setTime(o.k)} data-testid={`tod-${o.k}`} className={`rounded-xl px-2.5 py-1 font-medium ${time === o.k ? 'bg-gold-500 text-forest-950' : 'text-ivory/75 hover:text-ivory'}`}>
          {o.l}
        </button>
      ))}
      <span className="mx-1 h-4 w-px bg-white/15" />
      <button
        onClick={() => setQuality(quality === 'cinematic' ? 'balanced' : 'cinematic')}
        data-testid="quality"
        title="Cinematic adds ambient occlusion, soft shadows, bloom and film tone mapping. Balanced is lighter on older laptops."
        className={`rounded-xl px-2.5 py-1 font-medium ${quality === 'cinematic' ? 'bg-ivory text-forest-950' : 'text-ivory/75 hover:text-ivory'}`}
      >
        {quality === 'cinematic' ? 'Cinematic' : 'Balanced'}
      </button>
    </div>
  );
}

const VIEWS: { key: ViewMode; label: string; icon: typeof IconCube }[] = [
  { key: 'plan', label: 'Master Plan', icon: IconGrid },
  { key: 'estate3d', label: 'Estate 3D', icon: IconCube },
  { key: '3d', label: 'Plot 3D', icon: IconCube },
  { key: '2d', label: '2D Blueprint Grid', icon: IconGrid },
  { key: 'heat', label: 'Area Utilization Heatmap', icon: IconHeat },
];

class WebGLBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Loading() {
  return (
    <div className="grid h-full place-items-center bg-gradient-to-b from-[#cfe3ee] to-[#b9c99a]">
      <div className="flex items-center gap-3 rounded-full bg-white/80 px-4 py-2 text-sm text-forest-900 shadow">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-forest-700 border-t-transparent" /> Preparing the estate model…
      </div>
    </div>
  );
}

function Stat({ label, value, testId }: { label: string; value: number; testId: string }) {
  return (
    <div>
      <div className="eyebrow text-ivory/55">{label}</div>
      <div className="text-[15px] font-semibold text-ivory" data-testid={testId}>
        <AnimatedNumber value={value} format={(n) => formatNum(n)} />
        <span className="ml-1 text-[11px] font-normal text-ivory/50">sq.ft.</span>
      </div>
    </div>
  );
}

export function EstateCanvas() {
  const view = useEstateStore((s) => s.view);
  const setView = useEstateStore((s) => s.setView);
  const layout = useLayout();
  const plot = usePlot();
  const presenting = useEstateStore((s) => s.presenting);
  const canvasFull = useEstateStore((s) => s.canvasFull);
  const setCanvasFull = useEstateStore((s) => s.setCanvasFull);
  const util = layout.utilizationPct;

  async function toggleFull() {
    if (canvasFull) {
      setCanvasFull(false);
      await exitFullscreen();
      return;
    }
    setCanvasFull(true);
    // Real browser full screen when allowed; otherwise the view still fills the window.
    await enterFullscreen();
  }

  return (
    <div className="absolute inset-0 overflow-hidden bg-forest-950">
      <AnimatePresence initial={false}>
        <motion.div key={view} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          {presenting ? null : view === 'plan' ? (
            <MasterPlan />
          ) : view === 'estate3d' ? (
            <WebGLBoundary fallback={<MasterPlan />}>
              <Suspense fallback={<Loading />}>
                <Estate3D />
              </Suspense>
            </WebGLBoundary>
          ) : view === '3d' ? (
            <WebGLBoundary fallback={<Plan2D mode="blueprint" />}>
              <Suspense fallback={<Loading />}>
                <Scene3D />
              </Suspense>
            </WebGLBoundary>
          ) : (
            <Plan2D mode={view === '2d' ? 'blueprint' : 'heat'} />
          )}
        </motion.div>
      </AnimatePresence>

      {/* view switcher */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
        <div className="glass-dark pointer-events-auto flex rounded-2xl p-1 shadow-xl">
          {VIEWS.map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => setView(key)} className={`relative flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium ${view === key ? 'text-forest-950' : 'text-ivory/75 hover:text-ivory'}`} data-testid={`view-${key}`}>
              {view === key && <motion.span layoutId="view-pill" className="absolute inset-0 rounded-xl bg-gold-500" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <Icon className="relative" width={14} height={14} />
              <span className="relative hidden xl:inline">{label}</span>
              <span className="relative xl:hidden">{label.split(' ')[0]}</span>
            </button>
          ))}
        </div>
        <div className="flex-1" />
        {(view === '3d' || view === 'estate3d') && <LookControls />}
        {(view === '2d' || view === 'heat' || view === '3d') && (
          <div className={`glass-dark pointer-events-auto hidden rounded-2xl px-3 py-2 text-right text-[11px] leading-tight 2xl:block`}>
            <div className="eyebrow text-gold-400">
              {plot.label}
              {plot.cents ? ` · ${plot.cents} cents` : ''}
            </div>
            <div className="num text-ivory/85">
              {formatNum(layout.site.totalSqft)} sq.ft. on the surveyed boundary · {layout.site.edges.length} sides
            </div>
            <div className="num text-ivory/50">12% farm road & utility · {formatNum(layout.site.infraSqft)} sq.ft.</div>
          </div>
        )}
        <button
          onClick={() => void toggleFull()}
          data-testid="canvas-full"
          title={canvasFull ? 'Exit full view (Esc)' : 'Show this view full screen'}
          className="glass-dark pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-medium text-ivory/85 shadow-xl hover:text-gold-300"
        >
          {canvasFull ? <IconShrink /> : <IconExpand />}
          <span className="hidden sm:inline">{canvasFull ? 'Exit full view' : 'Full view'}</span>
        </button>
      </div>

      {view === 'heat' && (
        <div className="glass-dark absolute right-4 top-24 w-48 rounded-2xl p-3 text-[11px]">
          <div className="eyebrow mb-1.5 text-gold-400">Profit density</div>
          <div className="h-2 rounded-full" style={{ background: HEAT_GRADIENT }} />
          <div className="mt-1 flex justify-between text-ivory/60">
            <span>Low ₹/sq.ft.</span>
            <span>High</span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-ivory/70">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#9AA3A8]" /> Infrastructure (12%)
          </div>
          <div className="mt-1 flex items-center gap-2 text-ivory/70">
            <span className="h-2.5 w-2.5 rounded-sm border border-white/30" /> Unused land
          </div>
        </div>
      )}

      {/* area overlay */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4">
        <div className="glass-dark pointer-events-auto rounded-2xl px-4 py-3 shadow-2xl" data-testid="area-overlay">
          <div className="grid grid-cols-4 items-end gap-4">
            <Stat label="Total Area" value={layout.site.totalSqft} testId="area-total" />
            <Stat label="Allocated" value={layout.allocatedSqft} testId="area-allocated" />
            <Stat label="Remaining Free" value={layout.freeSqft} testId="area-free" />
            <div>
              <div className="flex items-baseline justify-between">
                <span className="eyebrow text-ivory/55">Utilization</span>
                <span className="num text-sm font-semibold text-gold-400" data-testid="area-util">
                  {formatPct(util, 1)}
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                <div className="relative h-full">
                  <div className="absolute inset-y-0 left-0 bg-slate-400/70" style={{ width: `${(layout.site.infraSqft / layout.site.totalSqft) * 100}%` }} />
                  <motion.div
                    className="absolute inset-y-0 rounded-r-full bg-gradient-to-r from-gold-400 to-gold-500"
                    initial={false}
                    animate={{ left: `${(layout.site.infraSqft / layout.site.totalSqft) * 100}%`, width: `${(layout.footprintSqft / layout.site.totalSqft) * 100}%` }}
                    transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                  />
                </div>
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-ivory/45">
                <span>■ Infra</span>
                <span className="text-gold-400/80">■ Projects</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
