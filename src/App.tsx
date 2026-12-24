import { useEffect, useState } from 'react';
import { useIsFullscreen } from './utils/fullscreen';
import { Presentation } from './components/Presentation';
import { Landing } from './components/landing/Landing';
import { TopBar } from './components/TopBar';
import { EstateCanvas } from './components/canvas/EstateCanvas';
import { RightPane } from './components/panel/RightPane';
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
    <div className="flex h-full flex-col overflow-hidden">
      {page === 'home' ? (
        <Landing />
      ) : (
        <>
          <TopBar />
          <main className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-visible">
            <section className={canvasFull ? 'fixed inset-0 z-[80] bg-forest-950' : 'relative h-[56vh] shrink-0 lg:h-auto lg:w-[60%]'}>
              <EstateCanvas />
            </section>
            <aside className="min-h-0 shrink-0 border-l border-forest-900/10 bg-gradient-to-b from-ivory to-[#EEF1EC] lg:w-[40%] lg:overflow-y-auto">
              <RightPane />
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
