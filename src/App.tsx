import { useEffect, useState } from 'react';
import { useIsFullscreen } from './utils/fullscreen';
import { Presentation } from './components/Presentation';
import { Landing } from './components/landing/Landing';
import { TopBar } from './components/TopBar';
import { EstateCanvas } from './components/canvas/EstateCanvas';
import { FarmBackdrop } from './components/farmArt';
import { PlotPicker } from './components/PlotPicker';
import { PaneTabs, RightPane, type PaneTab } from './components/panel/RightPane';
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
  const [tab, setTab] = useState<PaneTab>('projects');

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
      if (e.key === 'Escape' && !useEstateStore.getState().presenting) setCanvasFull(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canvasFull, setCanvasFull]);

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {page === 'home' ? (
        <Landing />
      ) : (
        <>
          <FarmBackdrop />
          <TopBar />
          <main className="relative grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto max-lg:auto-rows-max p-3 lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[auto_minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[minmax(0,1fr)_430px]">
            <div className="min-w-0">
              <PlotPicker />
            </div>
            <div className="order-3 min-w-0 lg:order-none">
              <PaneTabs tab={tab} setTab={setTab} />
            </div>
            <section id="estate-layout" aria-label="Estate layout" className={canvasFull ? 'fixed inset-0 z-[80] bg-[#E6EAD5]' : 'glass-panel h-[400px] sm:h-[480px] min-w-0 scroll-mt-3 overflow-hidden lg:h-auto'}>
              <EstateCanvas />
            </section>
            <aside aria-label="Projects" className="glass-panel order-4 min-w-0 overflow-hidden lg:order-none lg:min-h-0">
              <RightPane tab={tab} setTab={setTab} />
            </aside>
          </main>
        </>
      )}
      <Presentation />
      <RoiDrawer />
      <SettingsModal />
      <ToastHost />
    </div>
  );
}
