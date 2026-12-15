import { useEffect } from 'react';
import { Presentation } from './components/Presentation';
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

  // Seed data renders instantly; if a sheet is configured, sync in the background.
  useEffect(() => {
    if (hasExplicitSource()) void runSync();
  }, [runSync]);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <TopBar />
      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="relative h-[62vh] shrink-0 lg:h-auto lg:w-[60%]">
          <EstateCanvas />
        </section>
        <aside className="min-h-0 flex-1 overflow-y-auto border-l border-forest-900/10 bg-gradient-to-b from-ivory to-[#EEF1EC] lg:w-[40%] lg:flex-none">
          <RightPane />
        </aside>
      </main>
      <Presentation />
      <RoiDrawer />
      <SettingsModal />
      <ToastHost />
    </div>
  );
}
