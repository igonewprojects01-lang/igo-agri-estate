import type { ModelKey, Project } from '../types';

/**
 * Project catalogue: livestock and aquaculture only (the client removed all crops, 25 Dec 2026).
 * Every unit keeps the size, cost and profit of its IGO ROI document.
 */

export const PROJECT_SHEET_ID = '1BZuF_uva0PI36snZFUDx4aC_HVEMdvCHp3x8haLWn-o';
export const PROJECT_SHEET_URL = `https://docs.google.com/spreadsheets/d/${PROJECT_SHEET_ID}/edit`;
const CATEGORY = {
  aqua: { name: 'Aquaculture', tab: 900175717 },
  livestock: { name: 'Livestock', tab: 318864080 },
} as const;
const gdoc = (id: string) => `https://docs.google.com/document/d/${id}/edit`;

const flat = (n: number) => [n, n, n, n, n];

interface Spec {
  id: string;
  name: string;
  cat: keyof typeof CATEGORY;
  model: ModelKey;
  accent: string;
  /** Capital cost as written in the ROI document */
  capital: number;
  /** Capital is quoted excluding GST */
  exGst?: boolean;
  /** Net profit Years 1–5 as written in the ROI document */
  profits: number[];
  /** Revenue a year in the ROI document, for the running costs */
  revenue: number;
  /** Size of one unit, ft */
  unit: { w: number; d: number };
  basisLabel: string;
  /** Link to the ROI document */
  roi: string;
  description: string;
  /** Extra note on how the figures were read */
  note?: string;
}

const inr = (n: number) => `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;

function toProject(s: Spec): Project {
  const { name: category, tab } = CATEGORY[s.cat];
  return {
    id: s.id,
    name: s.name,
    category,
    widthFt: Math.max(s.unit.w, s.unit.d),
    depthFt: Math.min(s.unit.w, s.unit.d),
    cost: s.capital,
    exGst: s.exGst,
    year1Profit: s.profits[0],
    growthPct: 0,
    yearProfits: s.profits,
    capexPct: 100,
    opexRatioPct: (1 - s.profits[0] / s.revenue) * 100,
    roiSheetUrl: s.roi,
    driveDocsUrl: `${PROJECT_SHEET_URL}#gid=${tab}`,
    model: s.model,
    accent: s.accent,
    description: s.description,
    sourceNote: `ROI document (${s.basisLabel}): capital ${inr(s.capital)}${s.exGst ? ' excluding GST' : ''}; net profit Y1–Y5 ${s.profits.map(inr).join(' / ')}. Shown for one complete unit.${s.note ? ` ${s.note}` : ''}`,
    fromSheet: true,
    basis: { label: s.basisLabel, capital: s.capital, yearProfits: s.profits },
  };
}

const SPECS: Spec[] = [
  // ── Aquaculture ─────────────────────────────────────────────────────
  {
    id: 'mud-crab',
    name: 'Mud Crab Fattening',
    cat: 'aqua',
    model: 'crab',
    accent: '#B5651D',
    capital: 6_90_300,
    profits: flat(4_65_000),
    revenue: 16_80_000,
    unit: { w: 20, d: 10 },
    basisLabel: '200 sq.ft. unit',
    roi: gdoc('1faBW9TZuW4iVXqGJQhysozotuYMKB2m5DdkAEUhasVw'),
    description: '200 crabs in vertical boxes with recirculating aquaculture, 7 cycles a year.',
  },
  {
    id: 'seabass-tank',
    name: 'Seabass Tank Culture',
    cat: 'aqua',
    model: 'biofloc',
    accent: '#2F7FC1',
    capital: 3_38_800,
    profits: flat(2_36_540),
    revenue: 4_48_000,
    unit: { w: 40, d: 25 },
    basisLabel: '1,000 sq.ft. unit',
    roi: gdoc('1cbsotwq8QQo-9r3Hwx1b2CLumQHnovwNy17wP0VgfKQ'),
    description: 'Two 23 m³ tanks of Asian seabass with aeration, 2 cycles a year.',
  },

  // ── Livestock ───────────────────────────────────────────────────────
  {
    id: 'goat',
    name: 'Goat Farming',
    cat: 'livestock',
    model: 'goat',
    accent: '#B7793F',
    capital: 17_57_800,
    exGst: true,
    profits: flat(26_10_000),
    revenue: 74_00_000,
    unit: { w: 55, d: 40 },
    basisLabel: '100-goat unit (2,200 sq.ft.)',
    roi: 'roi/goat-farming-roi.pdf',
    description: 'Elevated super-structure goat shed, 2,200 sq.ft. at 22 sq.ft. per goat (55 × 40 ft); 3 fattening cycles a year (Ramadan, Bakrid, normal sales).',
    note: 'IGO Goat Farming ROI Report: shed 2,200 sq.ft. = ₹17,57,800 excluding GST. Revenue ₹74,00,000 − expenses ₹45,00,000 = ₹29,00,000, less 10% tolerance = ₹26,10,000 net a year.',
  },
];

export const SHEET_PROJECTS: Project[] = SPECS.map(toProject);
