import { motion } from 'framer-motion';
import { useState } from 'react';
import { PRESETS } from '../data/projectsData';
import { useFinance, useLayout, usePlot } from '../store/selectors';
import { useEstateStore } from '../store/useEstateStore';
import { formatNum } from '../utils/format';
import { enterFullscreen, exitFullscreen, useIsFullscreen } from '../utils/fullscreen';
import { IconDownload, IconExpand, IconSettings, IconShrink, IconSync } from './icons';

function SyncChip() {
  const sync = useEstateStore((s) => s.sync);
  const map = {
    seed: { dot: 'bg-slate-300', text: 'Seed data' },
    loading: { dot: 'bg-gold-400 animate-pulse', text: 'Syncing…' },
    synced: { dot: 'bg-emerald-400', text: sync.kind === 'synced' ? `Synced ${new Date(sync.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '' },
    error: { dot: 'bg-red-400', text: 'Sync error · seed data' },
  }[sync.kind];
  return (
    <span
      data-testid="sync-chip"
      title={sync.kind === 'error' ? sync.message : undefined}
      className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] text-ivory/80 xl:inline-flex"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${map.dot}`} />
      {map.text}
    </span>
  );
}

export function TopBar() {
  const plots = useEstateStore((s) => s.plots);
  const plotId = useEstateStore((s) => s.plotId);
  const setPlot = useEstateStore((s) => s.setPlot);
  const presetId = useEstateStore((s) => s.presetId);
  const loadPreset = useEstateStore((s) => s.loadPreset);
  const runSync = useEstateStore((s) => s.runSync);
  const syncing = useEstateStore((s) => s.sync.kind === 'loading');
  const setSettingsOpen = useEstateStore((s) => s.setSettingsOpen);
  const plot = usePlot();
  const layout = useLayout();
  const finance = useFinance();
  const [pdfBusy, setPdfBusy] = useState(false);
  const isFs = useIsFullscreen();

  async function toggleFullscreen() {
    if (isFs) return exitFullscreen();
    const ok = await enterFullscreen();
    if (!ok) {
      useEstateStore
        .getState()
        .showToast('This page blocks full screen. Press F11, or open the app in its own browser tab. Use "Full view" on the map for a full-window view.', 'warn');
    }
  }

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
    <header className="relative z-20 shrink-0 bg-forest-900 text-ivory shadow-[0_4px_30px_rgba(3,24,15,0.35)]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(212,175,55,0.14),transparent_55%)]" />
      <div className="relative flex items-center gap-4 px-5 pb-2 pt-3">
        <button className="flex items-center gap-3 text-left" onClick={() => useEstateStore.getState().setPage('home')} title="Back to the estate home page" data-testid="home-btn">
          <div className="h-11 w-[112px] overflow-hidden rounded-xl bg-white shadow-[0_4px_14px_rgba(212,175,55,0.35)] ring-2 ring-gold-500/70">
            <img src={`${import.meta.env.BASE_URL}igo-logo.jpeg`} alt="IGO Group logo" className="h-full w-full object-cover" style={{ objectPosition: '50% 52%' }} />
          </div>
          <div className="leading-tight">
            <div className="font-display text-lg font-bold tracking-wide">
              IGO <span className="text-gold-500">Agri Estate</span>
            </div>
            <div className="text-[10px] uppercase tracking-[0.22em] text-ivory/55">Interactive Land &amp; ROI Configurator</div>
          </div>
        </button>

        <div className="ml-auto flex items-center gap-2">
          <SyncChip />
          <button className="btn-ghost" onClick={() => void runSync()} disabled={syncing} data-testid="sync-btn">
            <IconSync className={syncing ? 'animate-spin' : ''} />
            <span className="hidden 2xl:inline">Sync Google Sheet</span>
          </button>
          <button className="btn-ghost px-2.5" onClick={() => setSettingsOpen(true)} aria-label="Data source settings" title="Data source settings">
            <IconSettings />
          </button>
          <button
            className="btn-ghost"
            onClick={() => void toggleFullscreen()}
            data-testid="fullscreen-btn"
            title={isFs ? 'Exit full screen (Esc)' : 'Open the app full screen'}
          >
            {isFs ? <IconShrink /> : <IconExpand />}
            <span className="hidden lg:inline">{isFs ? 'Exit full screen' : 'Full screen'}</span>
          </button>
          <button className="btn-ghost border-gold-500/60 text-gold-300" onClick={() => useEstateStore.getState().setPresenting(true)} data-testid="present-btn" title="Full-screen cinematic tour of the estate for investors">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 4h18v12H3z" />
              <path d="M10 8l5 3-5 3z" fill="currentColor" />
              <path d="M8 20h8M12 16v4" />
            </svg>
            <span className="hidden md:inline">Present</span>
          </button>
          <button className="btn-gold" onClick={() => void downloadPdf()} disabled={pdfBusy} data-testid="pdf-btn">
            <IconDownload />
            <span className="hidden whitespace-nowrap md:inline">{pdfBusy ? 'Preparing…' : 'Proposal PDF'}</span>
          </button>
        </div>
      </div>

      <div className="relative flex flex-wrap items-end gap-x-6 gap-y-2 px-5 pb-3">
        <div>
          <div className="eyebrow mb-1 text-gold-400/90">Agri Estate Plot</div>
          <div className="seg bg-white/5 ring-1 ring-white/10">
            {plots.map((p) => {
              const active = p.id === plotId;
              return (
                <button key={p.id} onClick={() => setPlot(p.id)} title={p.cents ? `${p.label} · ${p.cents} cents` : p.label} className={`seg-btn ${active ? 'text-forest-950' : 'text-ivory/75 hover:text-ivory'}`} data-testid={`plot-${p.id}`}>
                  {active && <motion.span layoutId="plot-pill" className="absolute inset-0 rounded-lg bg-gold-500" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                  <span className="relative flex items-center gap-1.5">
                    {p.color && <span className="h-2 w-2 rounded-sm ring-1 ring-white/40" style={{ background: p.color }} />}
                    {p.number ? `P${p.number}` : p.label}
                    {p.cents && <span className={`num text-[10px] ${active ? 'text-forest-950/70' : 'text-ivory/45'}`}>{p.cents}¢</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="pb-1.5 text-xs text-ivory/70">
          {plot.cents && (
            <>
              <span className="num font-semibold text-ivory">{plot.cents} cents</span>
              <span className="mx-2 text-ivory/30">|</span>
            </>
          )}
          <span className="num font-semibold text-ivory">{formatNum(layout.site.totalSqft)}</span> sq.ft.
          <span className="mx-2 text-ivory/30">|</span>
          <span className="num">₹{formatNum(finance.landCost)}</span>
          {plot.ratePerSqft && <span className="text-ivory/45"> incl. {plot.gstPct}% GST</span>}
        </div>

        <div className="min-w-0 flex-1">
          <div className="eyebrow mb-1 whitespace-nowrap text-gold-400/90">Quick-start layouts (optional)</div>
          <div className="seg max-w-full overflow-x-auto bg-white/5 ring-1 ring-white/10">
            {PRESETS.map((p) => {
              const active = p.id === presetId;
              return (
                <button
                  key={p.id}
                  onClick={() => loadPreset(p.id)}
                  title={p.tagline}
                  className={`seg-btn ${active ? 'text-forest-950' : 'text-ivory/75 hover:text-ivory'}`}
                  data-testid={`preset-${p.id}`}
                >
                  {active && <motion.span layoutId="preset-pill" className="absolute inset-0 rounded-lg bg-ivory" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                  <span className="relative">{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="hidden pb-1.5 text-right text-xs text-ivory/60 2xl:block">
          Total investment <span className="num ml-1 font-semibold text-gold-400">₹{formatNum(finance.totalInvestment)}</span>
        </div>
      </div>
    </header>
  );
}
