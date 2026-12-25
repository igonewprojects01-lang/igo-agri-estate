import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useFinance, useLayout, usePlot } from '../store/selectors';
import { useEstateStore } from '../store/useEstateStore';
import { enterFullscreen, exitFullscreen, useIsFullscreen } from '../utils/fullscreen';
import { IconDownload, IconExpand, IconSettings, IconShrink, IconSync } from './icons';

function SyncDot() {
  const sync = useEstateStore((s) => s.sync);
  const map = {
    seed: { dot: 'bg-slate-300', text: 'Using built-in data' },
    loading: { dot: 'bg-gold-400 animate-pulse', text: 'Syncing…' },
    synced: { dot: 'bg-emerald-400', text: sync.kind === 'synced' ? `Synced ${new Date(sync.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '' },
    error: { dot: 'bg-red-400', text: 'Sync failed · built-in data' },
  }[sync.kind];
  return (
    <span className="flex items-center gap-2 px-3 py-2 text-xs text-forest-900/55" data-testid="sync-chip" title={sync.kind === 'error' ? sync.message : undefined}>
      <span className={`h-1.5 w-1.5 rounded-full ${map.dot}`} />
      {map.text}
    </span>
  );
}

/** Secondary actions, kept out of the way in one menu. */
function MoreMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const runSync = useEstateStore((s) => s.runSync);
  const setSettingsOpen = useEstateStore((s) => s.setSettingsOpen);
  const isFs = useIsFullscreen();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  async function toggleFullscreen() {
    setOpen(false);
    if (isFs) return exitFullscreen();
    const ok = await enterFullscreen();
    if (!ok) useEstateStore.getState().showToast('This page blocks full screen. Press F11, or use "Full view" on the map.', 'warn');
  }

  const item = 'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-forest-900 hover:bg-forest-900/[0.05]';
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((v) => !v)} className="btn-glass h-10 w-10 justify-center px-0" aria-label="More options" aria-expanded={open} data-testid="more-btn">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open && (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="absolute right-0 top-12 z-50 w-64 rounded-2xl border border-forest-900/10 bg-white p-1.5 shadow-[0_20px_50px_-12px_rgba(22,29,20,0.45)]">
          <button className={item} onClick={() => void toggleFullscreen()} data-testid="fullscreen-btn">
            {isFs ? <IconShrink /> : <IconExpand />} {isFs ? 'Exit full screen' : 'Full screen'}
          </button>
          <button
            className={item}
            onClick={() => {
              setOpen(false);
              void runSync();
            }}
            data-testid="sync-btn"
          >
            <IconSync /> Sync Google Sheet
          </button>
          <button
            className={item}
            onClick={() => {
              setOpen(false);
              setSettingsOpen(true);
            }}
          >
            <IconSettings /> Data source settings
          </button>
          <div className="mt-1 border-t border-forest-900/10 pt-1">
            <SyncDot />
          </div>
        </motion.div>
      )}
    </div>
  );
}

export function TopBar() {
  const plot = usePlot();
  const layout = useLayout();
  const finance = useFinance();
  const [pdfBusy, setPdfBusy] = useState(false);

  async function downloadPdf() {
    setPdfBusy(true);
    try {
      const { generateProposalPdf } = await import('../services/proposalPdf');
      const s = useEstateStore.getState();
      await generateProposalPdf({ plot, layout, finance, projects: s.projects, selections: s.selections, scenario: s.scenario, share: s.share });
      s.showToast('Investor proposal PDF downloaded', 'success');
    } catch (e) {
      useEstateStore.getState().showToast(`PDF failed: ${e instanceof Error ? e.message : String(e)}`, 'error');
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <header className="glass-panel relative z-30 mx-3 mt-3 shrink-0 text-forest-950">
      <div className="flex items-center gap-3 px-3 py-2 lg:gap-5">
        <button className="flex shrink-0 items-center gap-3 text-left" onClick={() => useEstateStore.getState().setPage('home')} title="Back to the estate home page" data-testid="home-btn">
          <span className="h-9 w-[88px] overflow-hidden rounded-lg bg-white ring-1 ring-gold-500/60">
            <img src={`${import.meta.env.BASE_URL}igo-logo.jpeg`} alt="IGO Group logo" className="h-full w-full object-cover" style={{ objectPosition: '50% 52%' }} />
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block font-display text-[17px] font-bold">Agri Estate planner</span>
            <span className="block text-xs text-forest-900/65">IGO Agri Techfarms</span>
          </span>
        </button>

        <div className="flex-1" />

        <div className="flex shrink-0 items-center gap-2">
          <button className="btn-glass h-10" onClick={() => useEstateStore.getState().setPresenting(true)} data-testid="present-btn" title="Full-screen tour of the estate for investors">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5v14l11-7z" />
            </svg>
            <span className="hidden md:inline">Present</span>
          </button>
          <button className="btn-gold h-10" onClick={() => void downloadPdf()} disabled={pdfBusy} data-testid="pdf-btn">
            <IconDownload />
            <span className="hidden whitespace-nowrap md:inline">{pdfBusy ? 'Preparing…' : 'Proposal PDF'}</span>
          </button>
          <MoreMenu />
        </div>
      </div>
    </header>
  );
}
