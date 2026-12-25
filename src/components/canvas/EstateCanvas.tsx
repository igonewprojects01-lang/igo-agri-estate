import { motion } from 'framer-motion';
import { Component, lazy, Suspense, type ReactNode } from 'react';
import { useLayout, usePlot } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { ViewMode } from '../../types';
import { formatNum } from '../../utils/format';
import { enterFullscreen, exitFullscreen } from '../../utils/fullscreen';
import { IconExpand, IconShrink } from '../icons';
import { MasterPlan } from './MasterPlan';
import { Plan2D } from './Plan2D';
import { PriceList } from './PriceList';

const Scene3D = lazy(() => import('./Scene3D'));
const Estate3D = lazy(() => import('./Estate3D'));

const VIEWS: { key: ViewMode; label: string }[] = [
  { key: 'plan', label: 'Estate layout' },
  { key: 'estate3d', label: 'Estate 3D' },
  { key: '3d', label: 'Plot 3D' },
  { key: '2d', label: 'Plot plan' },
  { key: 'prices', label: 'Prices' },
];

function LookControls() {
  const time = useEstateStore((s) => s.timeOfDay);
  const setTime = useEstateStore((s) => s.setTimeOfDay);
  const quality = useEstateStore((s) => s.quality);
  const setQuality = useEstateStore((s) => s.setQuality);
  const cls = 'h-9 rounded-lg border border-white/50 bg-white/85 px-2.5 text-[13px] font-medium text-forest-900 shadow';
  return (
    <div className="absolute right-3 top-3 z-[35] flex gap-2">
      <select id="time-of-day" aria-label="Light" className={cls} value={time} onChange={(e) => setTime(e.target.value as 'morning' | 'noon' | 'golden')}>
        <option value="morning">Morning light</option>
        <option value="noon">Midday light</option>
        <option value="golden">Golden hour</option>
      </select>
      <select id="quality" aria-label="3D detail" className={cls} value={quality} onChange={(e) => setQuality(e.target.value as 'cinematic' | 'balanced')}>
        <option value="cinematic">High detail</option>
        <option value="balanced">Faster</option>
      </select>
    </div>
  );
}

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
      <div className="flex items-center gap-3 rounded-full bg-white/85 px-4 py-2 text-sm text-forest-900 shadow">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-forest-700 border-t-transparent" /> Preparing the estate model…
      </div>
    </div>
  );
}

/** How much of the selected plot is used. */
function AreaBar() {
  const layout = useLayout();
  const plot = usePlot();
  const total = layout.site.totalSqft;
  const infra = (layout.site.infraSqft / total) * 100;
  const used = (layout.footprintSqft / total) * 100;
  return (
    <div className="num flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3 text-[13px]" data-testid="area-overlay">
      <span className="font-semibold">
        {plot.label}: <span data-testid="area-total">{formatNum(total)}</span> sq.ft.
      </span>
      <div className="h-2.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-forest-900/[0.14]" role="img" aria-label={`${Math.round(infra + used)} percent of the plot is used`}>
        <div className="flex h-full">
          <div className="h-full bg-[#B9A77D]" style={{ width: `${infra}%` }} />
          <motion.div className="h-full bg-forest-700" initial={false} animate={{ width: `${used}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        </div>
      </div>
      <span className="text-forest-900/75">
        <i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[#B9A77D] align-middle" />
        Road 12%
      </span>
      <span className="text-forest-900/75">
        <i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-forest-700 align-middle" />
        Projects <span data-testid="area-util">{used.toFixed(0)}%</span>
      </span>
      <span className="font-semibold">
        <span data-testid="area-free">{formatNum(layout.freeSqft)}</span> sq.ft. free
      </span>
    </div>
  );
}

export function EstateCanvas() {
  const view = useEstateStore((s) => s.view);
  const setView = useEstateStore((s) => s.setView);
  const presenting = useEstateStore((s) => s.presenting);
  const canvasFull = useEstateStore((s) => s.canvasFull);
  const setCanvasFull = useEstateStore((s) => s.setCanvasFull);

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
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 p-1.5">
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto" role="tablist" aria-label="Choose a view">
          {VIEWS.map(({ key, label }) => (
            <button
              key={key}
              role="tab"
              aria-selected={view === key}
              onClick={() => setView(key)}
              data-testid={`view-${key}`}
              className={`relative min-h-[40px] whitespace-nowrap rounded-xl px-3.5 text-sm font-medium transition ${view === key ? 'text-forest-950' : 'text-forest-900/75 hover:bg-white/40 hover:text-forest-950'}`}
            >
              {view === key && <motion.span layoutId="view-pill" className="absolute inset-0 rounded-xl bg-white/90 shadow" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
        <button onClick={() => void toggleFull()} data-testid="canvas-full" aria-label={canvasFull ? 'Exit full view' : 'Full view'} title={canvasFull ? 'Exit full view (Esc)' : 'Full view'} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-forest-900 hover:bg-white/50">
          {canvasFull ? <IconShrink /> : <IconExpand />}
        </button>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
          <motion.div key={view} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
            {presenting ? null : view === 'plan' ? (
              <MasterPlan />
            ) : view === 'prices' ? (
              <PriceList />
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
              <Plan2D mode="blueprint" />
            )}
          </motion.div>
        {(view === '3d' || view === 'estate3d') && <LookControls />}
      </div>

      <AreaBar />
    </div>
  );
}
