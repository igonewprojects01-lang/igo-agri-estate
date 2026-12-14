import { create } from 'zustand';
import { DEFAULT_PLOT_ID, DEFAULT_PRESET_ID, PRESETS, SEED_PLOTS, SEED_PROJECTS } from '../data/projectsData';
import { fitSelections, fits } from '../engine/packing';
import { syncFromSheet } from '../services/sheetSync';
import type { Plot, Project, Scenario, Selections, ShareModel, SyncStatus, ViewMode } from '../types';

export interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'warn' | 'success' | 'error';
}

interface EstateState {
  plots: Plot[];
  projects: Project[];
  sync: SyncStatus;
  plotId: string;
  presetId: string;
  selections: Selections;
  view: ViewMode;
  scenario: Scenario;
  share: ShareModel;
  selectedKey: string | null;
  highlightProjectId: string | null;
  drawerProjectId: string | null;
  settingsOpen: boolean;
  toast: Toast | null;

  setPlot: (id: string) => void;
  loadPreset: (id: string) => void;
  addUnit: (projectId: string) => void;
  removeUnit: (projectId: string) => void;
  removeProject: (projectId: string) => void;
  setView: (v: ViewMode) => void;
  setScenario: (s: Scenario) => void;
  setShare: (s: ShareModel) => void;
  selectUnit: (key: string | null) => void;
  highlightProject: (projectId: string | null) => void;
  openDrawer: (projectId: string | null) => void;
  setSettingsOpen: (open: boolean) => void;
  showToast: (message: string, tone?: Toast['tone']) => void;
  runSync: () => Promise<void>;
}

const getPlot = (plots: Plot[], id: string) => plots.find((p) => p.id === id) ?? plots[0];

function presetSelections(plot: Plot, projects: Project[], presetId: string) {
  const preset = PRESETS.find((p) => p.id === presetId);
  if (!preset) return { selections: {}, skipped: [] as { projectId: string; count: number }[] };
  const scale = Math.max(1, Math.floor(plot.acres));
  return fitSelections(plot, projects, preset.items.map((i) => [i.projectId, i.qty * scale]));
}

function skippedMessage(projects: Project[], skipped: { projectId: string; count: number }[]) {
  const names = skipped.map((s) => `${s.count}× ${projects.find((p) => p.id === s.projectId)?.name ?? s.projectId}`);
  return `Insufficient land area — skipped ${names.join(', ')}`;
}

const initialPlot = getPlot(SEED_PLOTS, DEFAULT_PLOT_ID);
const initial = presetSelections(initialPlot, SEED_PROJECTS, DEFAULT_PRESET_ID);

let toastSeq = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useEstateStore = create<EstateState>()((set, get) => ({
  plots: SEED_PLOTS,
  projects: SEED_PROJECTS,
  sync: { kind: 'seed' },
  plotId: initialPlot.id,
  presetId: DEFAULT_PRESET_ID,
  selections: initial.selections,
  view: '3d',
  scenario: 'base',
  share: 'self',
  selectedKey: null,
  highlightProjectId: null,
  drawerProjectId: null,
  settingsOpen: false,
  toast: null,

  setPlot: (id) => {
    const { plots, projects, selections, presetId } = get();
    const plot = getPlot(plots, id);
    // Presets rescale with plot size; custom builds keep their units and are trimmed if needed.
    const res =
      presetId !== 'custom'
        ? presetSelections(plot, projects, presetId)
        : fitSelections(plot, projects, Object.entries(selections));
    set({ plotId: plot.id, selections: res.selections, selectedKey: null });
    if (res.skipped.length) get().showToast(skippedMessage(projects, res.skipped), 'warn');
  },

  loadPreset: (id) => {
    const { plots, plotId, projects } = get();
    const res = presetSelections(getPlot(plots, plotId), projects, id);
    set({ presetId: id, selections: res.selections, selectedKey: null, highlightProjectId: null });
    if (res.skipped.length) get().showToast(skippedMessage(projects, res.skipped), 'warn');
  },

  addUnit: (projectId) => {
    const { plots, plotId, projects, selections } = get();
    const next = { ...selections, [projectId]: (selections[projectId] ?? 0) + 1 };
    if (!fits(getPlot(plots, plotId), projects, next)) {
      get().showToast('Insufficient land area for another unit on this plot', 'warn');
      return;
    }
    set({ selections: next, presetId: 'custom', highlightProjectId: projectId });
  },

  removeUnit: (projectId) => {
    const { selections, selectedKey } = get();
    const qty = (selections[projectId] ?? 0) - 1;
    const next = { ...selections };
    if (qty <= 0) delete next[projectId];
    else next[projectId] = qty;
    const stillThere = selectedKey && (!selectedKey.startsWith(`${projectId}-`) || Number(selectedKey.split('-').pop()) < qty);
    set({ selections: next, presetId: 'custom', selectedKey: stillThere ? selectedKey : null });
  },

  removeProject: (projectId) => {
    const next = { ...get().selections };
    delete next[projectId];
    const sel = get().selectedKey;
    set({ selections: next, presetId: 'custom', selectedKey: sel?.startsWith(`${projectId}-`) ? null : sel });
  },

  setView: (view) => set({ view }),
  setScenario: (scenario) => set({ scenario }),
  setShare: (share) => set({ share }),
  selectUnit: (key) =>
    set({ selectedKey: key, highlightProjectId: key ? key.slice(0, key.lastIndexOf('-')) : get().highlightProjectId }),
  highlightProject: (projectId) => set({ highlightProjectId: projectId }),
  openDrawer: (projectId) => set({ drawerProjectId: projectId }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),

  showToast: (message, tone = 'info') => {
    if (toastTimer) clearTimeout(toastTimer);
    const id = ++toastSeq;
    set({ toast: { id, message, tone } });
    toastTimer = setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null });
    }, 4200);
  },

  runSync: async () => {
    set({ sync: { kind: 'loading' } });
    try {
      const { projects, plots, warnings } = await syncFromSheet();
      const { plotId, selections } = get();
      const plot = plots.find((p) => p.id === plotId) ?? plots.find((p) => p.acres === getPlot(get().plots, plotId).acres) ?? plots[0];
      const res = fitSelections(plot, projects, Object.entries(selections));
      set({ projects, plots, plotId: plot.id, selections: res.selections, sync: { kind: 'synced', at: Date.now(), projects: projects.length, plots: plots.length } });
      get().showToast(
        `Synced ${projects.length} projects & ${plots.length} plots from Google Sheet${warnings.length ? ` · ${warnings.join('; ')}` : ''}`,
        warnings.length ? 'warn' : 'success',
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      set({ projects: SEED_PROJECTS, plots: SEED_PLOTS, sync: { kind: 'error', message } });
      const { plotId, selections } = get();
      const plot = getPlot(SEED_PLOTS, plotId);
      set({ plotId: plot.id, selections: fitSelections(plot, SEED_PROJECTS, Object.entries(selections)).selections });
      get().showToast(`Sheet sync failed — using built-in seed data. ${message}`, 'error');
    }
  },
}));
