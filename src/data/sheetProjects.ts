import type { ModelKey, Project } from '../types';
import { SQFT_PER_CENT } from './estatePlan';

/**
 * Project catalogue: livestock and aquaculture only (the client removed all crops, 25 Dec 2026).
 * Every unit keeps the size, cost and profit of its IGO ROI document.
 */

export const PROJECT_SHEET_ID = '1BZuF_uva0PI36snZFUDx4aC_HVEMdvCHp3x8haLWn-o';
export const PROJECT_SHEET_URL = `https://docs.google.com/spreadsheets/d/${PROJECT_SHEET_ID}/edit`;
const TAB = { open: 0, polyhouse: 830159293, aqua: 900175717, newp: 318864080 } as const;
const tabUrl = (gid: number) => `${PROJECT_SHEET_URL}#gid=${gid}`;
const gdoc = (id: string) => `https://docs.google.com/document/d/${id}/edit`;

export const MODULE_CENTS = 5;
export const MODULE_SQFT = MODULE_CENTS * SQFT_PER_CENT; // 2,178
const ACRE_SQFT = 43_560;
/** Nominal module footprint (66 × 33 ft); the packer reshapes it to suit each plot */
const MOD_W = 66;
const MOD_D = MODULE_SQFT / MOD_W;

const flat = (n: number) => [n, n, n, n, n];

const CATEGORY = {
  open: 'Open Cultivation',
  polyhouse: 'Polyhouse',
  aqua: 'Aquaculture',
  newp: 'Livestock',
} as const;
type Cat = keyof typeof CATEGORY;

interface Spec {
  id: string;
  name: string;
  cat: Cat;
  model: ModelKey;
  accent: string;
  /** Capital cost as written in the ROI document */
  capital: number;
  /** Net profit Years 1–5 as written in (or derived from) the ROI document */
  profits: number[];
  /** Link to the ROI document */
  roi?: string;
  description: string;
  /** Extra note on how the yearly profits were read */
  note?: string;
  /** Area the document's figures are for, sq.ft. (default 1 acre) */
  basisSqft?: number;
  basisLabel?: string;
  /** Fixed footprint (aquaculture / livestock units) */
  unit?: { w: number; d: number };
  capexPct?: number;
  opexRatioPct?: number;
  /** Capital is quoted excluding GST */
  exGst?: boolean;
}

const inr = (n: number) => `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;

function toProject(s: Spec): Project {
  const basisSqft = s.basisSqft ?? ACRE_SQFT;
  const basisLabel = s.basisLabel ?? '1 acre';
  const isModule = !s.unit;
  const f = isModule ? MODULE_SQFT / basisSqft : 1;
  const yearProfits = s.profits.map((p) => p * f);
  const docText = `ROI document (${basisLabel}): capital ${inr(s.capital)}${s.exGst ? ' excluding GST' : ''}; net profit Y1–Y5 ${s.profits.map(inr).join(' / ')}.`;
  const scaleText = isModule ? ` Shown per ${MODULE_CENTS}-cent module (${MODULE_SQFT.toLocaleString('en-IN')} sq.ft.), i.e. × ${f.toFixed(3)}.` : ' Shown for one complete unit.';
  return {
    id: s.id,
    name: s.name,
    category: CATEGORY[s.cat],
    widthFt: s.unit ? Math.max(s.unit.w, s.unit.d) : MOD_W,
    depthFt: s.unit ? Math.min(s.unit.w, s.unit.d) : MOD_D,
    cost: s.capital * f,
    exGst: s.exGst,
    year1Profit: yearProfits[0],
    growthPct: 0,
    yearProfits,
    capexPct: s.capexPct ?? (s.cat === 'open' ? 70 : 80),
    opexRatioPct: s.opexRatioPct ?? 45,
    roiSheetUrl: s.roi ?? tabUrl(TAB[s.cat]),
    driveDocsUrl: tabUrl(TAB[s.cat]),
    model: s.model,
    accent: s.accent,
    description: s.description,
    sourceNote: `${docText}${scaleText}${s.note ? ` ${s.note}` : ''}`,
    fromSheet: true,
    areaModule: isModule,
    basis: { label: basisLabel, capital: s.capital, yearProfits: s.profits },
  };
}

const SPECS: Spec[] = [


  // ── Aquaculture (fixed units) ──────────────────────────────────────
  { id: 'mud-crab', name: 'Mud Crab Fattening', cat: 'aqua', model: 'crab', accent: '#B5651D', capital: 6_90_300, profits: flat(4_65_000), unit: { w: 20, d: 10 }, basisLabel: '200 sq.ft. unit', roi: gdoc('1faBW9TZuW4iVXqGJQhysozotuYMKB2m5DdkAEUhasVw'), description: '200 crabs in vertical boxes with recirculating aquaculture, 7 cycles a year.', capexPct: 100, opexRatioPct: (1 - 4_65_000 / 16_80_000) * 100 },
  { id: 'seabass-tank', name: 'Seabass Tank Culture', cat: 'aqua', model: 'biofloc', accent: '#2F7FC1', capital: 3_38_800, profits: flat(2_36_540), unit: { w: 40, d: 25 }, basisLabel: '1,000 sq.ft. unit', roi: gdoc('1cbsotwq8QQo-9r3Hwx1b2CLumQHnovwNy17wP0VgfKQ'), description: 'Two 23 m³ tanks of Asian seabass with aeration, 2 cycles a year.', capexPct: 100, opexRatioPct: (1 - 2_36_540 / 4_48_000) * 100 },

  // ── Livestock ───────────────────────────────────────────────────────
  { id: 'goat', name: 'Goat Farming', cat: 'newp', model: 'goat', accent: '#B7793F', capital: 17_57_800, exGst: true, profits: flat(26_10_000), unit: { w: 55, d: 40 }, basisLabel: '100-goat unit (2,200 sq.ft.)', roi: `roi/goat-farming-roi.pdf`, description: 'Elevated super-structure goat shed, 2,200 sq.ft. at 22 sq.ft. per goat (55 × 40 ft); 3 fattening cycles a year (Ramadan, Bakrid, normal sales).', note: 'IGO Goat Farming ROI Report: shed 2,200 sq.ft. = ₹17,57,800 excluding GST. Revenue ₹74,00,000 − expenses ₹45,00,000 = ₹29,00,000, less 10% tolerance = ₹26,10,000 net a year.', capexPct: 100, opexRatioPct: (1 - 26_10_000 / 74_00_000) * 100 },
];

export const SHEET_PROJECTS: Project[] = SPECS.map(toProject);
