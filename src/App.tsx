import { useCallback, useEffect, useState } from 'react';
import { useIsFullscreen } from './utils/fullscreen';
import { Presentation } from './components/Presentation';
import { Landing } from './components/landing/Landing';
import { TopBar } from './components/TopBar';
import { EstateCanvas } from './components/canvas/EstateCanvas';
import { FarmBackdrop } from './components/farmArt';
import { PlotPicker } from './components/PlotPicker';
import { CostPanel } from './components/panel/CostPanel';
import { FullViewPanels } from './components/panel/FullViewPanels';
import { ReturnsDialog } from './components/panel/ReturnsDialog';
import { ProjectsHead, RightPane } from './components/panel/RightPane';
import { RoiDrawer } from './components/panel/RoiDrawer';
import { SettingsModal } from './components/SettingsModal';
import { ToastHost } from './components/ToastHost';
import { hasExplicitSource } from './services/sheetSync';
import { useEstateStore } from './store/useEstateStore';

export default function App() {
  const runSync = useEstateStore((s) => s.runSync);
  const canvasFull = useEstateStore((s) => s.canvasFull);
  const page = useEstateStore((s) => s.page);
  const setCanvasFull = useEstateStore((s) => s.setCanvasFull);
  const isFs = useIsFullscreen();
  const [wasFs, setWasFs] = useState(false);
  const [returns, setReturns] = useState(false);
  // full view: which pop-up panels are open
  const [side, setSide] = useState(true);
  const [cost, setCost] = useState(true);
  const closeReturns = useCallback(() => setReturns(false), []);

  // Seed data renders instantly; if a sheet is configured, sync in the background.
  useEffect(() => {
    if (hasExplicitSource()) void runSync();
  }, [runSync]);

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
        <>
          <FarmBackdrop />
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
              <CostPanel onDetails={() => setReturns(true)} />
            </section>
          </main>
          {canvasFull && <FullViewPanels side={side} setSide={setSide} cost={cost} setCost={setCost} onDetails={() => setReturns(true)} />}
          {returns && <ReturnsDialog onClose={closeReturns} />}
        </>
      )}
      <Presentation />
      <RoiDrawer />
      <SettingsModal />
      <ToastHost />
    </div>
  );
}
