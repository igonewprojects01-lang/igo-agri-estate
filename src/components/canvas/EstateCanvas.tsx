import { motion } from 'framer-motion';
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Paused, useEstateStore } from '../../store/useEstateStore';
import type { ViewMode } from '../../types';
import { keepsViews } from '../../utils/device';
import { enterFullscreen, exitFullscreen } from '../../utils/fullscreen';
import { IconExpand, IconShrink } from '../icons';
import { LiveEstate } from './LiveEstate';
import { MasterPlan } from './MasterPlan';
import { Plan2D } from './Plan2D';
import { PriceList } from './PriceList';
import { Preparing } from './Preparing';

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
      <select id="quality" aria-label="3D detail" className={cls} value={quality} onChange={(e) => setQuality(e.target.value as 'auto' | 'cinematic' | 'balanced')}>
        <option value="auto">Auto detail</option>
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

type View3D = 'estate3d' | '3d';
const is3D = (v: ViewMode): v is View3D => v === 'estate3d' || v === '3d';

export function EstateCanvas() {
  const view = useEstateStore((s) => s.view);
  const setView = useEstateStore((s) => s.setView);
  const presenting = useEstateStore((s) => s.presenting);
  const canvasFull = useEstateStore((s) => s.canvasFull);
  const setCanvasFull = useEstateStore((s) => s.setCanvasFull);

  const [opened, setOpened] = useState(false);
  const [last, setLast] = useState<View3D>('estate3d');
  if (is3D(view) && last !== view) setLast(view);
  useEffect(() => {
    if (presenting) setOpened(false);
    else if (is3D(view)) setOpened(keepsViews());
    else if (!keepsViews()) setOpened(false);
  }, [view, presenting]);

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
      <div className={`flex items-center gap-2 p-1.5 ${canvasFull ? 'bg-white/60' : ''}`}>
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto" role="tablist" aria-label="Choose a view">
          {VIEWS.map(({ key, label }) => (
            <button
              key={key}
              role="tab"
              aria-selected={view === key}
              onClick={() => setView(key)}
              data-testid={`view-${key}`}
              className={`relative min-h-[40px] whitespace-nowrap rounded-xl px-2.5 text-sm xl:px-3.5 font-medium transition ${view === key ? 'text-forest-950' : 'text-forest-900/75 hover:bg-white/40 hover:text-forest-950'}`}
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
        {/* one live estate for both 3D views: the camera flies between them */}
        {!presenting && (is3D(view) || opened) && (
          <div className={`absolute inset-0 transition-opacity duration-200 ${is3D(view) ? 'opacity-100' : 'invisible opacity-0'}`} aria-hidden={!is3D(view)}>
            <Paused.Provider value={!is3D(view)}>
              <LiveEstate
                focus={last === '3d' ? 'plot' : 'estate'}
                testId="live-estate"
                fallback={
                  <WebGLBoundary fallback={last === 'estate3d' ? <MasterPlan /> : <Plan2D mode="blueprint" />}>
                    <Suspense fallback={<Preparing />}>{last === 'estate3d' ? <Estate3D /> : <Scene3D />}</Suspense>
                  </WebGLBoundary>
                }
              />
            </Paused.Provider>
          </div>
        )}
        {!presenting && !is3D(view) && (
          <motion.div key={view} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
            {view === 'plan' ? <MasterPlan /> : view === 'prices' ? <PriceList /> : <Plan2D mode="blueprint" />}
          </motion.div>
        )}
        {is3D(view) && <LookControls />}
      </div>
    </div>
  );
}
