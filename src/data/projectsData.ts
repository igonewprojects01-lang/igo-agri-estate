import type { Plot, Preset, Project } from '../types';
import { ESTATE_PLOTS } from './estatePlan';
import { SHEET_PROJECTS } from './sheetProjects';

/**
 * Seed data — used instantly on load and as the fallback whenever a Google Sheet
 * sync fails.
 *  - Plots: the 7-plot IGO Agri Estate (quotation + layout drawing), see estatePlan.ts.
 *  - Projects: the IGO R&D project list and its ROI documents, see sheetProjects.ts.
 */

export const SQFT_PER_ACRE = 43_560;
export const INFRA_RESERVE_PCT = 12;

export const SEED_PLOTS: Plot[] = ESTATE_PLOTS;

function dedupe(projects: Project[]) {
  const seen = new Set<string>();
  return projects.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}

/** Synced rows win; seed projects the sheet does not mention stay available. */
export function buildCatalog(sheetProjects: Project[]): Project[] {
  const ids = new Set(sheetProjects.map((p) => p.id));
  return dedupe([...sheetProjects, ...SHEET_PROJECTS.filter((p) => !ids.has(p.id))]);
}

export const SEED_PROJECTS: Project[] = SHEET_PROJECTS;

/** Every plot starts from bare land; clearing a plot reloads this. */
export const PRESETS: Preset[] = [
  { id: 'custom', name: 'Custom Build', tagline: 'Start from bare land', items: [] },
];

export const SCENARIOS = {
  conservative: { label: 'Conservative', short: '−20%', factor: 0.8 },
  base: { label: 'Realistic Base', short: 'Base', factor: 1 },
  optimistic: { label: 'Optimistic', short: '+10%', factor: 1.1 },
} as const;

export const SHARE_MODELS = {
  self: { label: '100% Self-Owned', short: '100%', investorPct: 100, note: 'You operate the estate and keep all profit.' },
  igo80: { label: 'IGO Managed 80/20', short: '80/20', investorPct: 80, note: 'IGO runs operations; 20% of net profit is IGO’s management share.' },
  igo70: { label: 'IGO Managed 70/30', short: '70/30', investorPct: 70, note: 'Full-service management incl. marketing & buy-back; 30% to IGO.' },
} as const;

export const DEFAULT_PLOT_ID = 'plot3';
