import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { DEFAULT_PROJECTS_TAB, DEFAULT_PROJECTS_URL, getSheetUrls, saveSheetUrls, toCsvUrl } from '../services/sheetSync';
import { useEstateStore } from '../store/useEstateStore';
import { IconX } from './icons';

export function SettingsModal() {
  const open = useEstateStore((s) => s.settingsOpen);
  const setOpen = useEstateStore((s) => s.setSettingsOpen);
  const runSync = useEstateStore((s) => s.runSync);
  const [urls, setUrls] = useState(getSheetUrls);

  useEffect(() => {
    if (open) setUrls(getSheetUrls());
  }, [open]);

  function save(sync: boolean) {
    saveSheetUrls(urls);
    setOpen(false);
    if (sync) void runSync();
  }

  const input = 'w-full rounded-xl border border-forest-900/15 bg-white px-3 py-2 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-500/30';

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-forest-950/60 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
          <motion.div
            role="dialog"
            aria-label="Data source settings"
            className="w-full max-w-xl rounded-3xl bg-ivory p-6 shadow-2xl"
            initial={{ y: 20, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 10, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <div className="eyebrow text-gold-600">Data source</div>
                <h2 className="font-display text-xl font-bold">Google Sheet connection</h2>
              </div>
              <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 hover:bg-forest-900/5" aria-label="Close">
                <IconX />
              </button>
            </div>

            <label className="mb-1 block text-xs font-semibold">Projects / ROI sheet link</label>
            <input className={input} value={urls.projectsUrl} onChange={(e) => setUrls({ ...urls, projectsUrl: e.target.value })} placeholder="https://docs.google.com/spreadsheets/d/…" data-testid="projects-url" />
            <div className="mt-2 grid grid-cols-[1fr_auto] items-end gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Tab name</label>
                <input className={input} value={urls.projectsTab} onChange={(e) => setUrls({ ...urls, projectsTab: e.target.value })} placeholder={DEFAULT_PROJECTS_TAB} />
              </div>
              <button className="rounded-xl border border-forest-900/15 px-3 py-2 text-xs hover:bg-white" onClick={() => setUrls({ ...urls, projectsUrl: DEFAULT_PROJECTS_URL, projectsTab: DEFAULT_PROJECTS_TAB })}>
                Use IGO ROI - 2026
              </button>
            </div>

            <label className="mb-1 mt-4 block text-xs font-semibold">Plots sheet link (optional)</label>
            <input className={input} value={urls.plotsUrl} onChange={(e) => setUrls({ ...urls, plotsUrl: e.target.value })} placeholder="Columns: id, label, acres, price_per_acre, appreciation_pct" />

            <div className="mt-4 rounded-2xl bg-forest-900/[0.04] p-3 text-xs leading-relaxed text-forest-900/75">
              <p>
                One row per project, with the columns id, name, category, width_ft, depth_ft, cost and year1_profit. Only livestock and aquaculture rows are used. The <b>ROI DASHBOARD</b> tab has no unit sizes, so the built-in ROI figures are kept for it.
              </p>
              <p className="mt-1.5">
                For the browser to read the sheet, share it as <b>Anyone with the link → Viewer</b>, or use <b>File → Share → Publish to web → CSV</b>. If the sheet can’t be read, the app keeps using
                the built-in figures.
              </p>
              {urls.projectsUrl && (
                <p className="mt-1.5 break-all text-[10px] text-forest-900/50">
                  Fetches: {toCsvUrl(urls.projectsUrl, urls.projectsTab)}
                </p>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button className="rounded-xl px-4 py-2 text-sm hover:bg-forest-900/5" onClick={() => save(false)}>
                Save
              </button>
              <button className="btn-gold" onClick={() => save(true)} data-testid="save-sync">
                Save &amp; Sync
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
