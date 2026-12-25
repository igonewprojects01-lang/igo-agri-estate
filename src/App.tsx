import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useIsFullscreen } from './utils/fullscreen';
import { Landing } from './components/landing/Landing';
import { TopBar } from './components/TopBar';
import { EstateCanvas } from './components/canvas/EstateCanvas';
import { SoftBackdrop } from './components/farmArt';
import { PlotPicker } from './components/PlotPicker';
import { CostPanel } from './components/panel/CostPanel';
import { FullViewPanels } from './components/panel/FullViewPanels';
import { ProjectsHead, RightPane } from './components/panel/RightPane';
import { ToastHost } from './components/ToastHost';
import { hasExplicitSource } from './services/sheetSync';
import { useEstateStore } from './store/useEstateStore';
import { whenIdle } from './utils/idle';

/* Opened on demand. The planner fetches them while the visitor looks around, so they open without a wait. */
const loadPresentation = () => import('./components/Presentation');
const loadDrawer = () => import('./components/panel/RoiDrawer');
const loadReturns = () => import('./components/panel/ReturnsDialog');
const loadSettings = () => import('./components/SettingsModal');
const Presentation = lazy(() => loadPresentation().then((m) => ({ default: m.Presentation })));
const RoiDrawer = lazy(() => loadDrawer().then((m) => ({ default: m.RoiDrawer })));
const ReturnsDialog = lazy(() => loadReturns().then((m) => ({ default: m.ReturnsDialog })));
const SettingsModal = lazy(() => loadSettings().then((m) => ({ default: m.SettingsModal })));

/** Stays true once `open` has been true, so a dialog can play its closing animation. */
function useOnce(open: boolean) {
  const [seen, setSeen] = useState(open);
  if (open && !seen) setSeen(true);
  return seen || open;
}

export default function App() {
  const runSync = useEstateStore((s) => s.runSync);
  const canvasFull = useEstateStore((s) => s.canvasFull);
  const page = useEstateStore((s) => s.page);
  const setCanvasFull = useEstateStore((s) => s.setCanvasFull);
  const presenting = useEstateStore((s) => s.presenting);
  const drawer = useOnce(useEstateStore((s) => s.drawerProjectId !== null));
  const settings = useOnce(useEstateStore((s) => s.settingsOpen));
  const isFs = useIsFullscreen();
  const [wasFs, setWasFs] = useState(false);
  const [returns, setReturns] = useState(false);
  // full view: which pop-up panels are open
  const [side, setSide] = useState(true);
  const [cost, setCost] = useState(true);
  const closeReturns = useCallback(() => setReturns(false), []);
  const openReturns = useCallback(() => setReturns(true), []);

  // Seed data renders instantly; if a sheet is configured, sync in the background.
  useEffect(() => {
    if (hasExplicitSource()) void runSync();
  }, [runSync]);

  // Planner: fetch what may be opened next while nothing else is going on.
  useEffect(() => {
    if (page !== 'app') return;
    return whenIdle([
      () => import('./components/canvas/Estate3D'),
      () => import('./components/canvas/Scene3D'),
      loadDrawer,
      loadReturns,
      loadPresentation,
      async () => whenIdle((await import('./components/canvas/warm')).WARM),
    ]);
  }, [page]);

  // Leaving browser full screen (Esc) also closes the full view.
  useEffect(() => {
    if (wasFs && !isFs && canvasFull) setCanvasFull(false);
    setWasFs(isFs);
  }, [isFs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Esc closes the full view when the browser did not grant real full screen.
  useEffect(() => {
    if (!canvasFull) return;
    const onKey = (e: KeyboardEvent) => {
      const s = useEstateStore.getState();
      if (e.key === 'Escape' && !e.defaultPrevented && !s.presenting && !s.drawerProjectId && !returns) setCanvasFull(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canvasFull, setCanvasFull, returns]);

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {page === 'home' ? (
        <Landing />
      ) : (
        <div className="page-in relative flex min-h-0 flex-1 flex-col">
          <SoftBackdrop />
          <TopBar />
          {/* From 768px up: plots, layout and costs on the left, projects on the right; the layout never moves.
              Phones: one column with the layout pinned at the top while the projects scroll. */}
          <main className="relative flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 md:grid md:grid-cols-[minmax(0,1fr)_var(--side-w)] md:grid-rows-[auto_minmax(230px,1fr)_var(--cost-h)]">
            <div className="min-w-0 shrink-0">
              <PlotPicker />
            </div>
            <div className="order-4 min-w-0 shrink-0 md:order-none">
              <ProjectsHead />
            </div>
            <section
              id="estate-layout"
              aria-label="Estate layout"
              className={
                canvasFull
                  ? `fixed inset-0 z-[80] bg-[#B9D189] ${side ? 'max-md:pb-[49dvh] md:pr-[calc(var(--side-w)+24px)]' : ''} ${cost ? 'md:pb-[calc(var(--cost-h)+24px)]' : ''}`
                  : 'glass-panel min-w-0 shrink-0 overflow-hidden max-md:sticky max-md:-top-3 max-md:rounded-t-lg max-md:z-20 max-md:h-[250px] max-md:bg-[#E9EFDB] md:min-h-0'
              }
            >
              <EstateCanvas />
            </section>
            <aside aria-label="Projects" className="glass-panel order-5 min-w-0 shrink-0 md:order-none md:row-span-2 md:min-h-0 md:overflow-y-auto">
              <RightPane />
            </aside>
            <section aria-label="Cost and profit" className="glass-panel order-3 min-w-0 shrink-0 overflow-hidden md:order-none md:min-h-0">
              <CostPanel onDetails={openReturns} />
            </section>
          </main>
          {canvasFull && <FullViewPanels side={side} setSide={setSide} cost={cost} setCost={setCost} onDetails={openReturns} />}
          <Suspense fallback={null}>{returns && <ReturnsDialog onClose={closeReturns} />}</Suspense>
          <Suspense fallback={null}>{drawer && <RoiDrawer />}</Suspense>
        </div>
      )}
      <Suspense fallback={<div className="fixed inset-0 z-[90] bg-black" />}>{presenting && <Presentation />}</Suspense>
      <Suspense fallback={null}>{settings && <SettingsModal />}</Suspense>
      <ToastHost />
    </div>
  );
}
