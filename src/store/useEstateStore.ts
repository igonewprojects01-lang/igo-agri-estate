import { create } from 'zustand';
import { DEFAULT_PLOT_ID, PRESETS, SEED_PLOTS, SEED_PROJECTS } from '../data/projectsData';
import { fitSelections, fits, fitsOnEmpty, makeRoomFor } from '../engine/packing';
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
  /** Saved plan of every plot (the active plot's live plan is `selections`) */
  plans: Plans;
  view: ViewMode;
  scenario: Scenario;
  share: ShareModel;
  selectedKey: string | null;
  highlightProjectId: string | null;
  drawerProjectId: string | null;
  settingsOpen: boolean;
  toast: Toast | null;
  /** 3D look */
  timeOfDay: 'morning' | 'noon' | 'golden';
  quality: 'cinematic' | 'balanced';
  presenting: boolean;
  /** When a project was last added: the layout zooms to that plot */
  focusAt: number;
  /** Map / 3D view fills the whole window */
  canvasFull: boolean;
  setCanvasFull: (v: boolean) => void;
  /** Landing page or the configurator */
  page: 'home' | 'app';
  setPage: (p: 'home' | 'app') => void;
  setTimeOfDay: (t: 'morning' | 'noon' | 'golden') => void;
  setQuality: (q: 'cinematic' | 'balanced') => void;
  setPresenting: (p: boolean) => void;

  setPlot: (id: string) => void;
  loadPreset: (id: string) => void;
  addUnit: (projectId: string) => void;
  makeRoom: (projectId: string) => void;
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

/** Fills the plot with the preset's mix, one unit of each project in turn, until nothing more fits. */
function presetSelections(plot: Plot, projects: Project[], presetId: string) {
  const preset = PRESETS.find((p) => p.id === presetId);
  const skipped: { projectId: string; count: number }[] = [];
  if (!preset) return { selections: {} as Selections, skipped };
  const known = new Set(projects.map((p) => p.id));
  let queue = preset.items.filter((i) => known.has(i.projectId)).map((i) => i.projectId);
  const selections: Selections = {};
  for (let guard = 0; queue.length && guard < 60; guard++) {
    const next: string[] = [];
    for (const id of queue) {
      const trial = { ...selections, [id]: (selections[id] ?? 0) + 1 };
      if (fits(plot, projects, trial)) {
        selections[id] = trial[id];
        next.push(id);
      } else if (!selections[id]) skipped.push({ projectId: id, count: 1 });
    }
    queue = next;
  }
  return { selections, skipped };
}

type Plans = Record<string, { presetId: string; selections: Selections }>;

/** Every plot starts as bare land: the customer chooses the projects. */
const EMPTY_PRESET_ID = 'custom';

function initialPlans(plots: Plot[]): Plans {
  const plans: Plans = {};
  for (const p of plots) plans[p.id] = { presetId: EMPTY_PRESET_ID, selections: {} };
  return plans;
}

function skippedMessage(projects: Project[], skipped: { projectId: string; count: number }[]) {
  const names = skipped.map((s) => `${s.count}× ${projects.find((p) => p.id === s.projectId)?.name ?? s.projectId}`);
  return `Insufficient land area — skipped ${names.join(', ')}`;
}

/** Adding a project always shows the overall layout, in 3D if the client is already looking at 3D. */
const overallView = (v: ViewMode): ViewMode => (v === '3d' || v === 'estate3d' ? 'estate3d' : 'plan');

const initialPlot = getPlot(SEED_PLOTS, DEFAULT_PLOT_ID);
const initialPlanMap = initialPlans(SEED_PLOTS);
const initial = initialPlanMap[initialPlot.id];

let toastSeq = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useEstateStore = create<EstateState>()((set, get) => ({
  plots: SEED_PLOTS,
  projects: SEED_PROJECTS,
  sync: { kind: 'seed' },
  plotId: initialPlot.id,
  presetId: initial.presetId,
  selections: initial.selections,
  plans: initialPlanMap,
  view: 'plan',
  scenario: 'base',
  share: 'self',
  selectedKey: null,
  highlightProjectId: null,
  drawerProjectId: null,
  settingsOpen: false,
  toast: null,
  timeOfDay: 'morning',
  quality: 'cinematic',
  presenting: false,
  focusAt: 0,
  canvasFull: false,
  setCanvasFull: (canvasFull) => set({ canvasFull }),
  page: typeof location !== 'undefined' && location.hash === '#plan' ? 'app' : 'home',
  setPage: (page) => {
    set({ page, canvasFull: false });
    try {
      history.replaceState(null, '', page === 'app' ? '#plan' : location.pathname + location.search);
    } catch {
      /* sandboxed frames may refuse history changes */
    }
  },
  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
  setQuality: (quality) => set({ quality }),
  setPresenting: (presenting) => set({ presenting, selectedKey: null }),

  setPlot: (id) => {
    const { plots, projects, selections, presetId, plotId, plans } = get();
    const plot = getPlot(plots, id);
    // Each plot keeps its own plan; switching plots saves the current one.
    const saved = { ...plans, [plotId]: { presetId, selections } };
    const target = saved[plot.id] ?? { presetId: EMPTY_PRESET_ID, selections: {} };
    const res = fitSelections(plot, projects, Object.entries(target.selections));
    set({ plotId: plot.id, presetId: target.presetId, selections: res.selections, plans: saved, selectedKey: null, highlightProjectId: null });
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
    const plot = getPlot(plots, plotId);
    if (!fits(plot, projects, next)) {
      get().showToast(
        fitsOnEmpty(plot, projects, projectId)
          ? 'This plot is already full — use “Make room” or remove a unit first'
          : 'Insufficient land area: this unit is larger than the plot’s usable area',
        'warn',
      );
      return;
    }
    set({ selections: next, presetId: 'custom', highlightProjectId: projectId, selectedKey: null, view: overallView(get().view), focusAt: Date.now() });
    get().showToast(`${projects.find((p) => p.id === projectId)?.name ?? projectId} placed on ${plot.label}`, 'success');
  },

  makeRoom: (projectId) => {
    const { plots, plotId, projects, selections } = get();
    const res = makeRoomFor(getPlot(plots, plotId), projects, selections, projectId);
    const name = (id: string) => projects.find((p) => p.id === id)?.name ?? id;
    if (!res || (res.selections[projectId] ?? 0) <= (selections[projectId] ?? 0)) {
      get().showToast(`Insufficient land area for ${name(projectId)} on this plot`, 'warn');
      return;
    }
    set({ selections: res.selections, presetId: 'custom', highlightProjectId: projectId, selectedKey: null, view: overallView(get().view), focusAt: Date.now() });
    const removed = Object.entries(res.removed).map(([id, n]) => `${n}× ${name(id)}`);
    get().showToast(`Added ${name(projectId)}${removed.length ? ` — made room by removing ${removed.join(', ')}` : ''}`, 'success');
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
