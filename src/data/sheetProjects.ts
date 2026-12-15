import type { ModelKey, Project } from '../types';
import { SQFT_PER_CENT } from './estatePlan';

/**
 * Project catalogue from the "IGO R&D AND NEWPROJECT - PROJECT LIST SHEET"
 * (Open Cultivation, Polyhouse Crop, Aquaculture and New Projects tabs) and the
 * ROI PDF / report each row links to. Figures read 14 Dec 2026.
 *
 * Crop ROIs are written per acre. On the 22–36-cent estate plots a crop is sold in
 * 5-cent modules (2,178 sq.ft.), so capital and profit are scaled by 5/100 of an acre.
 * The module's shape adapts to each plot (see engine/packing.ts).
 * Aquaculture and livestock units keep the size and figures of their ROI document.
 */

export const PROJECT_SHEET_ID = '1BZuF_uva0PI36snZFUDx4aC_HVEMdvCHp3x8haLWn-o';
export const PROJECT_SHEET_URL = `https://docs.google.com/spreadsheets/d/${PROJECT_SHEET_ID}/edit`;
const TAB = { open: 0, polyhouse: 830159293, aqua: 900175717, newp: 318864080 } as const;
const tabUrl = (gid: number) => `${PROJECT_SHEET_URL}#gid=${gid}`;
const pdf = (id: string) => `https://drive.google.com/file/d/${id}/view`;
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
  newp: 'Livestock & Units',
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
  // ── Open cultivation ────────────────────────────────────────────────
  { id: 'snake-gourd', name: 'Snake Gourd (Pandal)', cat: 'open', model: 'field', accent: '#5E9B3A', capital: 6_20_000, profits: flat(13_94_870), roi: pdf('19oepo-ZswPsctmQFq2gnYnyLJOevzsTd'), description: 'Manushree snake gourd on pandal with drip and mulch, 2 cycles a year.' },
  { id: 'small-onion', name: 'Small Onion', cat: 'open', model: 'field', accent: '#8C6BA8', capital: 6_20_000, profits: flat(15_63_225), roi: pdf('1NCvn-Nv2avpmoMG_UW1rXumMJ4b2mmc1'), description: 'Arka Bindu small onion on raised beds with drip, 3 cycles a year (10% tolerance applied).' },
  { id: 'ridge-gourd', name: 'Ridge Gourd (Pandal)', cat: 'open', model: 'field', accent: '#6FA347', capital: 6_30_000, profits: flat(11_74_776), roi: pdf('1DDKZH_nsrLpJRWKdOE4ytR6csB4RR5Fl'), description: 'East-West Naga F1 ridge gourd on pandal, 2 cycles a year (20% tolerance applied).' },
  { id: 'bottle-gourd', name: 'Bottle Gourd (Pandal)', cat: 'open', model: 'field', accent: '#7DB04B', capital: 6_20_000, profits: flat(11_26_120), roi: pdf('1BqByTSnpDkUiPknugdsY9xbucSrhsYUq'), description: 'Kashi Bahar bottle gourd on pandal with drip, 2 cycles a year.' },
  { id: 'cluster-bean', name: 'Cluster Bean', cat: 'open', model: 'field', accent: '#4E8F3A', capital: 5_20_000, profits: flat(10_43_715), description: 'Cluster bean on drip, 3 cycles a year.' },
  { id: 'lablab', name: 'Lablab (Avarai)', cat: 'open', model: 'field', accent: '#5C9A3C', capital: 5_40_000, profits: flat(9_23_640), roi: pdf('1eF7YbBq0evEM2xPO9iz_mUEOBUCVtZAM'), description: 'Arka Sambhram lablab, 4 short cycles a year (20% tolerance applied).' },
  { id: 'chilli', name: 'Chilli', cat: 'open', model: 'field', accent: '#C0392B', capital: 4_20_000, profits: flat(6_27_228), description: 'Hybrid chilli on mulched drip beds, 2 cycles a year (after 10% tolerance).' },
  { id: 'marigold', name: 'Marigold', cat: 'open', model: 'field', accent: '#E3A21A', capital: 4_80_000, profits: flat(5_69_104), description: 'Marigold for the festival and garland market, multiple flushes a year.' },
  { id: 'muskmelon', name: 'Muskmelon', cat: 'open', model: 'field', accent: '#9CBF4A', capital: 3_95_000, profits: flat(5_39_640), roi: pdf('1QxPm1iJrZYLj2NQVHsLyg5qP4XDFpGwu'), description: 'Arka Siri muskmelon on mulched drip beds, 3 cycles a year.' },
  { id: 'ginger', name: 'Ginger (Open)', cat: 'open', model: 'field', accent: '#6E9E3B', capital: 4_00_000, profits: flat(4_34_864), description: 'Raised-bed ginger on drip, ~9-month crop.', note: 'Profit = income ₹9,44,370 − running cost ₹5,09,506.' },
  { id: 'watermelon', name: 'Watermelon', cat: 'open', model: 'field', accent: '#4E9A3A', capital: 3_95_000, profits: flat(4_09_900), roi: pdf('1xN0cqDI3lWSiiQ5LPwAH6jdb8G-z0cnk'), description: 'Arka Aishwarya F1 watermelon, 2 cycles a year.' },
  { id: 'tapioca', name: 'Tapioca', cat: 'open', model: 'field', accent: '#3F7F35', capital: 3_95_000, profits: flat(4_03_850), roi: pdf('1-WxFkw6Gj2ZsW6ScuIuiHMAJV5OBYTSz'), description: 'Vellai Bondha tapioca on drip, 11-month crop.' },
  { id: 'garlic', name: 'Garlic', cat: 'open', model: 'field', accent: '#BFB59A', capital: 3_96_228, profits: flat(2_73_400), roi: pdf('11m-DpyFTz7DiKwvkSbPnpiaMEw8sitcV'), description: 'Ooty-1 garlic, 4-month crop.' },
  { id: 'soyabean', name: 'Soyabean', cat: 'open', model: 'field', accent: '#8FA84A', capital: 3_95_000, profits: flat(2_26_908), roi: pdf('1-zqZaKiWrnxXQ3kNJoJbTX1zebyVoQTQ'), description: 'Green Gold soyabean under sprinklers, 3 seasons a year.' },
  { id: 'moringa', name: 'Moringa', cat: 'open', model: 'trees', accent: '#7DB04B', capital: 3_95_000, profits: [4_69_392, 4_42_831, 4_42_831, 4_69_392, 4_42_831], description: 'Moringa for pods, 3-year cycle with ratoon crops.', note: 'Y1 main crop, Y2–Y3 ratoon, then replanted.' },
  { id: 'papaya', name: 'Papaya', cat: 'open', model: 'trees', accent: '#5C9A3C', capital: 4_18_000, profits: [4_62_825, 16_27_200, 4_62_825, 16_27_200, 4_62_825], roi: pdf('1-zJsSJP7QeDRgBSviBstC17_5nYj0fAP'), description: 'Red Lady papaya, 2-year crop with first harvest from month 8.', note: '10% tolerance applied; 2-year cycle repeated.' },
  { id: 'turkey-berry', name: 'Turkey Berry', cat: 'open', model: 'trees', accent: '#4C8C3A', capital: 3_95_000, profits: [3_84_000, 12_87_000, 12_87_000, 12_87_000, 12_87_000], roi: pdf('141uw0NwSt6xbpRasCKRyxE7jsBfMRbmz'), description: 'Thai eggplant (turkey berry), 3–5-year perennial bush.', note: 'Y2 profit held for Y3–Y5.' },
  { id: 'dragon-fruit', name: 'Dragon Fruit', cat: 'open', model: 'orchard', accent: '#C2185B', capital: 14_68_554, profits: [0, 6_01_150, 8_52_150, 16_68_150, 16_68_150], description: 'Pole-trellised dragon fruit on drip; first harvest at 14–18 months.', note: 'No harvest in Y1; Y4 profit held for Y5.' },
  { id: 'guava', name: 'Guava', cat: 'open', model: 'trees', accent: '#6FA347', capital: 5_39_142, profits: [-6_26_590, -1_89_310, 1_93_310, 5_75_930, 5_75_930], description: 'High-density guava; fruiting from Y2, full yield from Y4.', note: 'Y1–Y2 running cost exceeds income.' },
  { id: 'fig', name: 'Fig', cat: 'open', model: 'trees', accent: '#5E8F3E', capital: 3_95_000, profits: [-2_97_719, -2_97_719, 32_336, 32_336, 4_52_406], description: 'Fig orchard; long gestation, full yield from year 8.', note: 'Y1–Y2 income ₹2,70,045 vs running ₹5,67,764.' },
  { id: 'avocado', name: 'Avocado', cat: 'open', model: 'trees', accent: '#3E6B2F', capital: 4_50_000, profits: [0, 0, 0, 0, 3_95_342], roi: pdf('1P8FzC2YLlSJAp1XsLp1R4a69RtyyECRB'), description: 'Arka Supreme avocado, 25-year orchard; yield builds from year 3.', note: 'Document gives profit only from Y5 (₹18.3 L/yr from Y8); Y1–Y4 shown as nil.' },

  // ── Polyhouse ───────────────────────────────────────────────────────
  { id: 'dutch-rose', name: 'Dutch Rose', cat: 'polyhouse', model: 'polyhouse', accent: '#C62828', capital: 9_15_318, profits: flat(35_68_876), roi: gdoc('1_70-RwNG07cKdnxVmuhQ5rkgaFcmN2tFU-pQBhUbR4k'), description: '20,400 grafted Dutch roses in a naturally ventilated polyhouse, 4-year crop.' },
  { id: 'yellow-zucchini', name: 'Yellow Zucchini', cat: 'polyhouse', model: 'polyhouse', accent: '#E3B505', capital: 10_80_000, profits: flat(29_74_000), roi: pdf('1CukoKaiiITPSx6Mr16SN2N6HcWlh62GS'), description: 'Golden Glory F1 zucchini in polyhouse, 2 cycles a year.' },
  { id: 'gerbera', name: 'Gerbera', cat: 'polyhouse', model: 'polyhouse', accent: '#F06292', capital: 18_65_718, profits: [16_76_246, 27_05_366, 16_76_246, 27_05_366, 16_76_246], roi: gdoc('18lAuCV5gPn8KYOI8Wc1t8DgrMBKMi3STXUfe4rtI2MA'), description: 'Tissue-culture gerbera in polyhouse, 2-year crop then replanted.' },
  { id: 'gherkins', name: 'Gherkins (Buy-back)', cat: 'polyhouse', model: 'polyhouse', accent: '#558B2F', capital: 5_32_500, profits: flat(21_46_500), roi: pdf('1b6h5HDMNJV3A_anw3NZxi1IVpZ336ITS'), description: 'Parthenocarpic gherkins on trellis under contract buy-back, 3 cycles a year.' },
  { id: 'babys-breath', name: "Baby's Breath", cat: 'polyhouse', model: 'polyhouse', accent: '#E0E0E0', capital: 9_80_000, profits: [20_08_125, 21_36_000, 20_08_125, 21_36_000, 20_08_125], roi: pdf('14100rZ1oK5zRLYKnKlcokb6d2I52EnKv'), description: 'Gypsophila under controlled polyhouse, 3 cycles a year over a 2-year crop.', note: '10% / 20% (ratoon) tolerance applied.' },
  { id: 'chrysanthemum', name: 'Chrysanthemum', cat: 'polyhouse', model: 'polyhouse', accent: '#D9A62E', capital: 6_49_306, profits: flat(15_40_928), roi: pdf('1xABhBjbI9vuqs8WVcCLT7euvHEauu4o3'), description: 'Spray chrysanthemum cut flowers under polyhouse.' },
  { id: 'orchid', name: 'Orchid', cat: 'polyhouse', model: 'polyhouse', accent: '#AB47BC', capital: 12_20_754, profits: flat(12_41_666), roi: pdf('1itFT8Lp5gw8JGBh5Q8lymSmSHN_ytFjC'), description: 'Dendrobium / Phalaenopsis orchids in grow bags under shade house, 72,000 spikes a year.' },
  { id: 'blueberry', name: 'Blueberry (Biloxi)', cat: 'polyhouse', model: 'polyhouse', accent: '#3F51B5', capital: 15_78_650, profits: [0, -6_70_400, 6_08_800, 25_27_600, 25_27_600], roi: pdf('1Ta8sm8e6B7ys9L-mIf_qD9wERwWaILdr'), description: 'Biloxi blueberry in acidic grow-bag media; first harvest year 2, peak from year 4.', note: 'Y1 establishment (no harvest); Y2 = ₹6.4 L income − ₹13.1 L running.' },
  { id: 'vertical-ginger', name: 'Vertical Ginger', cat: 'polyhouse', model: 'hydroponics', accent: '#8D6E3F', capital: 40_17_020, profits: flat(13_42_980), roi: gdoc('1qOT-ciSUaIB6LqrLAk3qpDteKw6ZN2NwHvBOUZjN7fM'), basisSqft: 10_764, basisLabel: '1,000 sq.m', description: 'Ginger in 80 GI troughs on 16 vertical stands, 9-month crop.' },
  { id: 'vertical-turmeric', name: 'Vertical Turmeric', cat: 'polyhouse', model: 'hydroponics', accent: '#E0A100', capital: 41_43_187, profits: flat(13_07_780), roi: gdoc('1Kqmk03svI6dgf2S6-2Fth_Zs518HLSW8NtRM9IVT4X8'), basisSqft: 10_764, basisLabel: '1,000 sq.m', description: 'Lakadong turmeric in vertical troughs, cured and polished on site.' },

  // ── Aquaculture (fixed units) ──────────────────────────────────────
  { id: 'mud-crab', name: 'Mud Crab Fattening (RAS Box)', cat: 'aqua', model: 'mushroom', accent: '#B5651D', capital: 6_90_300, profits: flat(4_65_000), unit: { w: 20, d: 10 }, basisLabel: '200 sq.ft. unit', roi: gdoc('1faBW9TZuW4iVXqGJQhysozotuYMKB2m5DdkAEUhasVw'), description: '200 crabs in vertical boxes with recirculating aquaculture, 7 cycles a year.', capexPct: 85 },
  { id: 'seabass-tank', name: 'Seabass Tank Culture', cat: 'aqua', model: 'biofloc', accent: '#2F7FC1', capital: 3_38_800, profits: flat(2_36_540), unit: { w: 40, d: 25 }, basisLabel: '1,000 sq.ft. unit', roi: gdoc('1cbsotwq8QQo-9r3Hwx1b2CLumQHnovwNy17wP0VgfKQ'), description: 'Two 23 m³ tanks of Asian seabass with aeration, 2 cycles a year.', capexPct: 85 },

  // ── New projects / livestock (IGO ROI - 2026 dashboard) ─────────────
  { id: 'goat', name: 'Goat Farming (100 Goats)', cat: 'newp', model: 'goat', accent: '#B7793F', capital: 17_57_800, exGst: true, profits: flat(26_10_000), unit: { w: 55, d: 40 }, basisLabel: '100-goat unit (2,200 sq.ft.)', roi: `roi/goat-farming-roi.pdf`, description: 'Elevated super-structure goat shed, 2,200 sq.ft. at 22 sq.ft. per goat (55 × 40 ft); 3 fattening cycles a year (Ramadan, Bakrid, normal sales).', note: 'IGO Goat Farming ROI Report: shed 2,200 sq.ft. = ₹17,57,800 excluding GST. Revenue ₹74,00,000 − expenses ₹45,00,000 = ₹29,00,000, less 10% tolerance = ₹26,10,000 net a year.', capexPct: 100, opexRatioPct: 65 },
  { id: 'mushroom', name: 'Oyster Mushroom Unit (1,000 sq.ft.)', cat: 'newp', model: 'mushroom', accent: '#E9DFC8', capital: 12_00_000, exGst: true, profits: flat(7_30_600), unit: { w: 40, d: 25 }, basisLabel: '1,000 sq.ft. unit (40 × 25 ft)', roi: pdf('10Y0Dp-C-18xi-cFAF4EK0RQUA0ubRQ3c'), description: 'Oyster mushroom structure, 40 × 25 ft (P. florida), 1,600 bags, 6 cycles of 55 days a year.', note: 'IGO costing: construction 1,000 sq.ft. × ₹1,200 = ₹12,00,000 excluding GST. Profit from IGO/ROI/2026-27/024 at the low end (₹160/kg); at ₹200/kg it is ₹13,45,000 a year.', capexPct: 100, opexRatioPct: 70 },
  { id: 'microgreens', name: 'Microgreens (100 sq.ft.)', cat: 'newp', model: 'mushroom', accent: '#8BC34A', capital: 2_25_875, profits: flat(1_67_930), unit: { w: 10, d: 10 }, basisLabel: '100 sq.ft. unit', roi: 'https://docs.google.com/spreadsheets/d/1ewOVK1jPaATRPupJ70RtfAVVX29HOX_lGr_iDE1W2Mg/edit#gid=741440017', description: 'Multi-tier microgreen racks with LED grow lights.', note: 'From the IGO ROI - 2026 dashboard.', capexPct: 85, opexRatioPct: 50 },
];

export const SHEET_PROJECTS: Project[] = SPECS.map(toProject);
