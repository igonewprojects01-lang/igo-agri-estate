import type { ModelKey, Project } from '../types';

/**
 * Converts rows of the IGO "ROI DASHBOARD" sheet
 *   CROP NAME | % OF ROI | TYPE | CAP COST (WITH 18%) | ROI | IN
 * into configurator projects.
 *
 * The sheet has no land area, so each crop gets a profile here:
 *  - basis 'acre'  → the sheet figures are per acre; the configurator sells the crop
 *                    in ⅛-acre modules (5,445 sq.ft.) and scales cost and return to match.
 *  - basis 'unit'  → the sheet figures are for one complete unit with a fixed footprint.
 * Yearly profit = ROI ÷ period (years), held flat for Years 1–5.
 */

export const SHEET_ID = '1ewOVK1jPaATRPupJ70RtfAVVX29HOX_lGr_iDE1W2Mg';
export const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`;
export const sheetTabUrl = (gid?: number) => (gid ? `${SHEET_URL}#gid=${gid}` : SHEET_URL);

/** 5-cent module (2,178 sq.ft.), same as the project-list catalogue */
export const MODULE_FRACTION = 5 / 100;
const MODULE_W = 66;
const MODULE_D = 33;

export interface CropProfile {
  match: RegExp;
  id: string;
  name: string;
  category: string;
  model: ModelKey;
  accent: string;
  basis: 'acre' | 'unit';
  widthFt: number;
  depthFt: number;
  capexPct: number;
  opexRatioPct: number;
  /** Tab with the detailed cost sheet */
  gid?: number;
  description: string;
}

const acre = (p: Omit<CropProfile, 'basis' | 'widthFt' | 'depthFt'>): CropProfile => ({ ...p, basis: 'acre', widthFt: MODULE_W, depthFt: MODULE_D });

export const CROP_PROFILES: CropProfile[] = [
  acre({ match: /dragon/i, id: 'dragon-fruit', name: 'Dragon Fruit Orchard', category: 'Open Cultivation', model: 'orchard', accent: '#4C8C3A', capexPct: 85, opexRatioPct: 35, gid: 846494132, description: 'RCC-pole trellised dragon fruit with drip irrigation and night lighting for off-season flowering.' }),
  acre({ match: /\bfig/i, id: 'fig', name: 'Fig Orchard', category: 'Open Cultivation', model: 'trees', accent: '#5E8F3E', capexPct: 75, opexRatioPct: 35, gid: 374271205, description: 'High-density fig plantation on drip, long-life perennial with premium fresh & dried fruit market.' }),
  acre({ match: /guava/i, id: 'guava', name: 'Guava Orchard', category: 'Open Cultivation', model: 'trees', accent: '#6FA347', capexPct: 75, opexRatioPct: 38, description: 'Ultra-high-density guava with canopy management and drip fertigation.' }),
  acre({ match: /moringa/i, id: 'moringa', name: 'Moringa (Open Cultivation)', category: 'Open Cultivation', model: 'trees', accent: '#7DB04B', capexPct: 70, opexRatioPct: 40, gid: 182058790, description: 'Annual moringa for pods and leaf powder, harvested repeatedly through the year.' }),
  acre({ match: /aloe/i, id: 'aloe-vera', name: 'Aloe Vera', category: 'Open Cultivation', model: 'field', accent: '#7FA88C', capexPct: 70, opexRatioPct: 40, gid: 143523507, description: 'Raised-bed aloe vera with buy-back for gel and cosmetic processors.' }),
  acre({ match: /papaya/i, id: 'papaya', name: 'Papaya Plantation', category: 'Open Cultivation', model: 'trees', accent: '#5C9A3C', capexPct: 70, opexRatioPct: 40, gid: 1780176212, description: 'Taiwan Red Lady papaya on drip with mulching; fruiting from month 8–9.' }),
  acre({ match: /muskmelon/i, id: 'muskmelon', name: 'Muskmelon', category: 'Open Cultivation', model: 'field', accent: '#9CBF4A', capexPct: 65, opexRatioPct: 45, gid: 1843431651, description: 'Mulched-bed muskmelon on drip with fertigation, multiple short seasons a year.' }),
  acre({ match: /watermelon/i, id: 'watermelon', name: 'Watermelon', category: 'Open Cultivation', model: 'field', accent: '#4E9A3A', capexPct: 65, opexRatioPct: 45, gid: 292916987, description: 'Hybrid watermelon on mulched drip beds for summer markets.' }),
  acre({ match: /tapioca/i, id: 'tapioca', name: 'Tapioca', category: 'Open Cultivation', model: 'field', accent: '#3F7F35', capexPct: 65, opexRatioPct: 42, gid: 1203503650, description: 'Drip-irrigated tapioca with assured sago / starch factory offtake.' }),
  acre({ match: /ginger/i, id: 'ginger', name: 'Ginger (Open)', category: 'Open Cultivation', model: 'field', accent: '#6E9E3B', capexPct: 65, opexRatioPct: 45, gid: 1184364705, description: 'Raised-bed ginger with drip and shade-tolerant management, ~9-month crop.' }),
  acre({ match: /chilli/i, id: 'chilli-polyhouse', name: 'Chilli Polyhouse', category: 'Polyhouse', model: 'polyhouse', accent: '#3E8E41', capexPct: 80, opexRatioPct: 45, description: 'Protected chilli cultivation with fertigation and fogging inside a naturally ventilated polyhouse.' }),
  acre({ match: /chrysanth/i, id: 'chrysanthemum-polyhouse', name: 'Chrysanthemum Polyhouse', category: 'Polyhouse', model: 'polyhouse', accent: '#D9A62E', capexPct: 80, opexRatioPct: 45, gid: 836393470, description: 'Cut-flower chrysanthemum under polyhouse with photoperiod lighting for year-round blooms.' }),
  { match: /goat/i, id: 'goat', name: 'Goat Farming (100 Goats)', category: 'Animal Husbandry', model: 'goat', accent: '#B7793F', basis: 'unit', widthFt: 70, depthFt: 55, capexPct: 65, opexRatioPct: 40, description: 'Elevated slatted-floor super-structure for 100 goats with kidding pens, feed store and fenced paddock.' },
  { match: /micro\s*green/i, id: 'microgreens', name: 'Microgreens (100 sq.ft.)', category: 'Indoor', model: 'mushroom', accent: '#8BC34A', basis: 'unit', widthFt: 10, depthFt: 10, capexPct: 85, opexRatioPct: 50, gid: 741440017, description: 'Indoor multi-tier microgreen racks with LED grow lights in a compact 100 sq.ft. room.' },
  { match: /mushroom/i, id: 'mushroom', name: 'Mushroom Indoor (1,000 sq.ft.)', category: 'Indoor', model: 'mushroom', accent: '#E9DFC8', basis: 'unit', widthFt: 40, depthFt: 25, capexPct: 85, opexRatioPct: 50, gid: 1592959619, description: '40×25 ft PUF-panel climate-controlled oyster mushroom room with 2 × 1.5 TR AC, exhaust and racking.' },
];

export function findProfile(cropName: string): CropProfile | undefined {
  return CROP_PROFILES.find((p) => p.match.test(cropName));
}

/** "4 YEARS" → 4, "9 MONTHS" → 0.75, "1 YEAR" → 1 */
export function parsePeriodYears(raw: string): number | null {
  const s = (raw || '').toLowerCase();
  const n = parseFloat(s);
  if (!isFinite(n) || n <= 0) return null;
  return /month/.test(s) ? n / 12 : n;
}

export interface DashboardRow {
  crop: string;
  type: string;
  capCost: number;
  roi: number;
  period: string;
}

export function projectFromDashboard(row: DashboardRow): Project | null {
  const profile = findProfile(row.crop);
  const years = parsePeriodYears(row.period);
  if (!profile || !years || row.capCost <= 1 || row.roi <= 0) return null;

  const f = profile.basis === 'acre' ? MODULE_FRACTION : 1;
  const cost = row.capCost * f;
  const totalReturn = row.roi * f;
  // Sub-year crops (e.g. 9-month ginger) count one season per year.
  const annual = totalReturn / Math.max(1, years);
  const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
  const basisText =
    profile.basis === 'acre'
      ? `Sheet: ${inr(row.capCost)} capital cost and ${inr(row.roi)} return per acre over ${row.period.toLowerCase()}. Shown per 5-cent module (2,178 sq.ft.).`
      : `Sheet: ${inr(row.capCost)} capital cost and ${inr(row.roi)} return over ${row.period.toLowerCase()} for one complete unit.`;

  return {
    id: profile.id,
    name: profile.name,
    category: profile.category,
    widthFt: profile.widthFt,
    depthFt: profile.depthFt,
    cost,
    year1Profit: annual,
    growthPct: 0,
    yearProfits: Array(5).fill(annual) as number[],
    capexPct: profile.capexPct,
    opexRatioPct: profile.opexRatioPct,
    roiSheetUrl: sheetTabUrl(profile.gid),
    driveDocsUrl: sheetTabUrl(profile.gid),
    model: profile.model,
    accent: profile.accent,
    description: profile.description,
    sourceNote: `${basisText} Yearly profit = return ÷ period, held flat for Years 1–5.`,
    fromSheet: true,
    areaModule: profile.basis === 'acre',
  };
}

/**
 * Snapshot of the IGO ROI - 2026 "ROI DASHBOARD" tab (read 14 Dec 2026).
 * Used as seed data until "Sync Google Sheet" pulls the live version.
 */
export const DASHBOARD_SNAPSHOT: DashboardRow[] = [
  { crop: 'DRAGON FRUIT', type: 'OPEN CULTIVATION', capCost: 1_495_000, roi: 4_000_000, period: '4 YEARS' },
  { crop: 'FIG', type: 'OPEN CULTIVATION', capCost: 495_000, roi: 3_000_000, period: '8 YEARS' },
  { crop: 'GUAVA', type: 'OPEN CULTIVATION', capCost: 545_000, roi: 1_300_000, period: '4 YEARS' },
  { crop: 'MORINGA OPEN CULTIVATION', type: 'OPEN CULTIVATION', capCost: 395_000, roi: 1_100_000, period: '3 YEARS' },
  { crop: 'ALOEVERA', type: 'OPEN CULTIVATION', capCost: 495_000, roi: 1_500_000, period: '3 YEARS' },
  { crop: 'PAPAYA', type: 'OPEN CULTIVATION', capCost: 545_000, roi: 2_100_000, period: '2 YEARS' },
  { crop: 'MUSKMELON', type: 'OPEN CULTIVATION', capCost: 395_000, roi: 1_000_000, period: '1 YEAR' },
  { crop: 'WATERMELON', type: 'OPEN CULTIVATION', capCost: 395_000, roi: 1_000_000, period: '1 YEAR' },
  { crop: 'TAPIOCA', type: 'OPEN CULTIVATION', capCost: 595_000, roi: 1_350_000, period: '1 YEAR' },
  { crop: 'GINGER OPEN', type: 'OPEN CULTIVATION', capCost: 395_000, roi: 1_400_000, period: '9 MONTHS' },
  { crop: 'CHILLI POLYHOUSE', type: 'POLYHOUSE', capCost: 570_000, roi: 1_600_000, period: '1 YEAR' },
  { crop: 'CHRYSANTHEMUM POLYHOUSE', type: 'POLYHOUSE', capCost: 645_000, roi: 3_000_000, period: '1 YEAR' },
  { crop: 'GOAT FARMING ( 100 GOATS )', type: 'ELEVATED SUPER STRUCTURE', capCost: 1_245_000, roi: 3_000_000, period: '1 YEAR' },
  { crop: 'MICRO GREENS', type: 'INDOOR', capCost: 225_875, roi: 167_930, period: '1 YEAR' },
  { crop: 'MUSHROOM INDOOR', type: 'PUFF PANEL', capCost: 1_180_000, roi: 730_000, period: '1 YEAR' },
];
