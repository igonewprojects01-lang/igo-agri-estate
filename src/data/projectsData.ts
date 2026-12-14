import type { Plot, Preset, Project } from '../types';
import { DASHBOARD_SNAPSHOT, projectFromDashboard } from './cropProfiles';

/**
 * Seed data — used instantly on load and as the fallback whenever the
 * Google Sheet cannot be fetched or parsed.
 *
 * Crop & livestock projects come from the IGO ROI - 2026 sheet snapshot
 * (see cropProfiles.ts). Hydroponics and Biofloc are not in that sheet yet,
 * so they carry indicative placeholder figures and are labelled as such.
 */

export const SQFT_PER_ACRE = 43_560;
export const INFRA_RESERVE_PCT = 12;

/** ₹40 L / acre → 0.5 acre (21,780 sq.ft.) = ₹20,00,000 */
const PRICE_PER_ACRE = 40_00_000;

export const SEED_PLOTS: Plot[] = [
  { id: 'p025', label: '0.25 Acre', acres: 0.25, pricePerAcre: PRICE_PER_ACRE, appreciationPct: 10 },
  { id: 'p05', label: '0.5 Acre', acres: 0.5, pricePerAcre: PRICE_PER_ACRE, appreciationPct: 10 },
  { id: 'p1', label: '1 Acre', acres: 1, pricePerAcre: PRICE_PER_ACRE, appreciationPct: 10 },
  { id: 'p2', label: '2 Acres', acres: 2, pricePerAcre: PRICE_PER_ACRE, appreciationPct: 10 },
  { id: 'p5', label: '5 Acres', acres: 5, pricePerAcre: PRICE_PER_ACRE, appreciationPct: 10 },
];

const INDICATIVE_NOTE = 'Indicative placeholder — not in the IGO ROI sheet yet. Add a row to the sheet to replace these figures.';

export const INDICATIVE_PROJECTS: Project[] = [
  {
    id: 'hydroponics',
    name: 'Triple-Layer Hydroponics',
    category: 'Hydroponics',
    widthFt: 50,
    depthFt: 40,
    cost: 12_00_000,
    year1Profit: 5_60_000,
    growthPct: 5,
    capexPct: 80,
    opexRatioPct: 50,
    roiSheetUrl: '',
    driveDocsUrl: '',
    model: 'hydroponics',
    accent: '#5DBB63',
    description: 'Three-tier NFT channel racks under an insect-proof net house for lettuce, exotic greens and herbs.',
    sourceNote: INDICATIVE_NOTE,
    fromSheet: false,
  },
  {
    id: 'biofloc',
    name: 'Biofloc / RAS Aquaculture',
    category: 'Pisciculture',
    widthFt: 50,
    depthFt: 50,
    cost: 9_50_000,
    year1Profit: 5_20_000,
    growthPct: 5,
    capexPct: 75,
    opexRatioPct: 52,
    roiSheetUrl: '',
    driveDocsUrl: '',
    model: 'biofloc',
    accent: '#2F7FC1',
    description: 'Eight circular HDPE-lined tanks with aeration, backup power and filtration for Tilapia / Murrel culture.',
    sourceNote: INDICATIVE_NOTE,
    fromSheet: false,
  },
];

function dedupe(projects: Project[]) {
  const seen = new Set<string>();
  return projects.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}

export function buildCatalog(sheetProjects: Project[]): Project[] {
  const ids = new Set(sheetProjects.map((p) => p.id));
  return dedupe([...sheetProjects, ...INDICATIVE_PROJECTS.filter((p) => !ids.has(p.id))]);
}

export const SEED_PROJECTS: Project[] = buildCatalog(
  DASHBOARD_SNAPSHOT.map(projectFromDashboard).filter((p): p is Project => p !== null),
);

/** Preset quantities are for a 0.5-acre plot; they scale ×1 per acre on bigger plots. */
export const PRESETS: Preset[] = [
  {
    id: 'livestock',
    name: 'Fast-Payback Livestock',
    tagline: 'Goat farming + aquaculture + mushroom for the quickest break-even',
    items: [
      { projectId: 'goat', qty: 1 },
      { projectId: 'biofloc', qty: 1 },
      { projectId: 'mushroom', qty: 1 },
    ],
  },
  {
    id: 'protected',
    name: 'High-Tech Protected Farming',
    tagline: 'Polyhouse, hydroponics, mushroom & microgreens under climate control',
    items: [
      { projectId: 'chrysanthemum-polyhouse', qty: 1 },
      { projectId: 'hydroponics', qty: 1 },
      { projectId: 'mushroom', qty: 1 },
      { projectId: 'microgreens', qty: 1 },
    ],
  },
  {
    id: 'eco',
    name: 'Integrated Eco-Estate',
    tagline: 'Livestock, orchard and indoor crops in one closed loop',
    items: [
      { projectId: 'goat', qty: 1 },
      { projectId: 'dragon-fruit', qty: 1 },
      { projectId: 'mushroom', qty: 1 },
      { projectId: 'microgreens', qty: 1 },
    ],
  },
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

export const DEFAULT_PLOT_ID = 'p05';
export const DEFAULT_PRESET_ID = 'livestock';
