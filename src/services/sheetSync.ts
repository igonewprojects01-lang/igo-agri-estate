import Papa from 'papaparse';
import { SHEET_ID, projectFromDashboard } from '../data/cropProfiles';
import { SEED_PLOTS, SEED_PROJECTS } from '../data/projectsData';
import type { ModelKey, Plot, Project } from '../types';

/**
 * Google Sheet → app data layer.
 *
 * Two project sheet layouts are understood:
 *  1. IGO "ROI DASHBOARD" tab: CROP NAME | % OF ROI | TYPE | CAP COST (WITH 18%) | ROI | IN
 *  2. Explicit catalogue: id, name, category, width_ft, depth_ft, cost, year1_profit, … (see .env.example)
 *
 * The URL may be a "Publish to web" CSV link, a gviz CSV link, or a normal
 * docs.google.com/spreadsheets/d/<id>/edit link (converted to the gviz CSV endpoint;
 * that needs the sheet to be shared as "Anyone with the link can view").
 * Any failure falls back to seed data so the configurator always works.
 */

const LS_KEY = 'igo-estate.sheet-urls';

export const DEFAULT_PROJECTS_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`;
export const DEFAULT_PROJECTS_TAB = 'ROI DASHBOARD';

export interface SheetUrls {
  projectsUrl: string;
  projectsTab: string;
  plotsUrl: string;
}

export function getSheetUrls(): SheetUrls {
  let stored: Partial<SheetUrls> = {};
  try {
    stored = JSON.parse(localStorage.getItem(LS_KEY) ?? '{}') as Partial<SheetUrls>;
  } catch {
    stored = {};
  }
  return {
    projectsUrl: stored.projectsUrl ?? (import.meta.env.VITE_PROJECTS_CSV_URL || DEFAULT_PROJECTS_URL),
    projectsTab: stored.projectsTab ?? DEFAULT_PROJECTS_TAB,
    plotsUrl: stored.plotsUrl ?? (import.meta.env.VITE_PLOTS_CSV_URL || ''),
  };
}

/** True when the user (or .env) configured a source explicitly → auto-sync on load. */
export function hasExplicitSource(): boolean {
  return Boolean(localStorage.getItem(LS_KEY) || import.meta.env.VITE_PROJECTS_CSV_URL || import.meta.env.VITE_PLOTS_CSV_URL);
}

export function saveSheetUrls(urls: SheetUrls) {
  localStorage.setItem(LS_KEY, JSON.stringify(urls));
}

/** Turns a normal Sheets link into its CSV export endpoint. */
export function toCsvUrl(url: string, tab?: string): string {
  const u = url.trim();
  if (!u) return u;
  if (/output=csv|tqx=out:csv|format=csv/.test(u)) return u;
  const m = u.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (!m || m[1] === 'e') return u;
  const gid = u.match(/[#&?]gid=(\d+)/)?.[1];
  const base = `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv`;
  if (tab) return `${base}&sheet=${encodeURIComponent(tab)}`;
  return gid ? `${base}&gid=${gid}` : base;
}

const MODEL_KEYS: ModelKey[] = ['goat', 'crab', 'polyhouse', 'hydroponics', 'biofloc', 'mushroom', 'orchard', 'trees', 'field'];

/** Accepts 2900000 | ₹29,00,000 | 29L | 29 Lakh | 1.2 Cr | 45K | 12% */
export function parseAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/[,%\s]/g, '').replace(/^(₹|rs\.?|inr)/, '');
  let mult = 1;
  const m = s.match(/(crores?|cr|lakhs?|lacs?|l|k)$/);
  if (m) {
    const u = m[1];
    mult = u.startsWith('c') ? 1e7 : u === 'k' ? 1e3 : 1e5;
    s = s.slice(0, -u.length);
  }
  const n = Number(s);
  return s !== '' && isFinite(n) ? n * mult : null;
}

type Row = Record<string, string>;

function normaliseHeaders(rows: Row[]): Row[] {
  return rows.map((r) => {
    const out: Row = {};
    for (const [k, v] of Object.entries(r)) out[k.trim().toLowerCase().replace(/[\s-]+/g, '_')] = typeof v === 'string' ? v.trim() : v;
    return out;
  });
}

async function fetchCsv(url: string): Promise<Row[]> {
  let res: Response;
  try {
    res = await fetch(url, { cache: 'no-store' });
  } catch {
    throw new Error('Could not reach the sheet. Share it as "Anyone with the link can view" or publish the tab to the web as CSV.');
  }
  if (!res.ok) throw new Error(`Sheet returned HTTP ${res.status}. Check the link and sharing settings.`);
  const text = await res.text();
  if (/^\s*<!doctype html|^\s*<html/i.test(text)) throw new Error('The link returned a sign-in or web page, not CSV. Share the sheet by link or publish it as CSV.');
  const parsed = Papa.parse<Row>(text, { header: true, skipEmptyLines: true });
  if (parsed.errors.length && !parsed.data.length) throw new Error(parsed.errors[0].message);
  return normaliseHeaders(parsed.data);
}

const ACCENTS: Record<ModelKey, string> = {
  goat: '#B7793F',
  crab: '#B5651D',
  polyhouse: '#3E8E41',
  hydroponics: '#5DBB63',
  biofloc: '#2F7FC1',
  mushroom: '#E9DFC8',
  orchard: '#4C8C3A',
  trees: '#5E8F3E',
  field: '#6E9E3B',
};

export function rowToProject(r: Row, seedFallback?: Project): Project | null {
  const id = (r.id || '').toLowerCase();
  const name = r.name;
  const width = parseAmount(r.width_ft);
  const depth = parseAmount(r.depth_ft);
  const cost = parseAmount(r.cost);
  const y1 = parseAmount(r.year1_profit);
  if (!id || !name || !width || !depth || !cost || y1 === null) return null;
  const yp = ['year1_profit', 'year2_profit', 'year3_profit', 'year4_profit', 'year5_profit'].map((k) => parseAmount(r[k]));
  const modelRaw = (r.model || '').toLowerCase() as ModelKey;
  const model = MODEL_KEYS.includes(modelRaw) ? modelRaw : seedFallback?.model ?? 'field';
  return {
    id,
    name,
    category: r.category || seedFallback?.category || 'Agritech',
    widthFt: Math.max(width, depth),
    depthFt: Math.min(width, depth),
    cost,
    year1Profit: y1,
    growthPct: parseAmount(r.growth_pct) ?? seedFallback?.growthPct ?? 0,
    yearProfits: yp.every((v) => v !== null) ? (yp as number[]) : undefined,
    capexPct: parseAmount(r.capex_pct) ?? seedFallback?.capexPct ?? 75,
    opexRatioPct: parseAmount(r.opex_ratio_pct) ?? seedFallback?.opexRatioPct ?? 45,
    roiSheetUrl: r.roi_sheet_url || seedFallback?.roiSheetUrl || '',
    driveDocsUrl: r.drive_docs_url || seedFallback?.driveDocsUrl || '',
    model,
    accent: r.accent || seedFallback?.accent || ACCENTS[model],
    description: r.description || seedFallback?.description || '',
    sourceNote: 'Synced from the Google Sheet catalogue.',
    fromSheet: true,
  };
}

function dashboardRows(rows: Row[]): { projects: Project[]; skipped: string[] } {
  const keys = Object.keys(rows[0] ?? {});
  const capKey = keys.find((k) => k.startsWith('cap_cost')) ?? 'cap_cost';
  const projects: Project[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const crop = r.crop_name;
    if (!crop) continue;
    const p = projectFromDashboard({
      crop,
      type: r.type ?? '',
      capCost: parseAmount(r[capKey]) ?? 0,
      roi: parseAmount(r.roi) ?? 0,
      period: r.in ?? '',
    });
    if (!p) skipped.push(crop);
    else if (!seen.has(p.id)) {
      seen.add(p.id);
      projects.push(p);
    }
  }
  return { projects, skipped };
}

export function rowToPlot(r: Row): Plot | null {
  const acres = parseAmount(r.acres);
  const price = parseAmount(r.price_per_acre);
  if (!acres || !price) return null;
  return {
    id: r.id || `p${acres}`,
    label: r.label || `${acres} Acre${acres > 1 ? 's' : ''}`,
    acres,
    pricePerAcre: price,
    appreciationPct: parseAmount(r.appreciation_pct) ?? 10,
  };
}

export interface SyncResult {
  projects: Project[];
  plots: Plot[];
  warnings: string[];
}

const ESTATE_CATEGORY = /livestock|animal|aqua|pisci|fish|poultry|dairy/i;

export async function syncFromSheet(urls: SheetUrls = getSheetUrls()): Promise<SyncResult> {
  if (!urls.projectsUrl && !urls.plotsUrl) {
    throw new Error('No Google Sheet link configured. Open Settings to add one.');
  }
  const warnings: string[] = [];
  const seedById = new Map(SEED_PROJECTS.map((p) => [p.id, p]));

  let projects = SEED_PROJECTS;
  if (urls.projectsUrl) {
    const rows = await fetchCsv(toCsvUrl(urls.projectsUrl, urls.projectsTab));
    if (!rows.length) throw new Error('The projects sheet is empty');
    if ('crop_name' in rows[0]) {
      const { projects: parsed } = dashboardRows(rows);
      if (!parsed.length) throw new Error('No usable rows in the ROI dashboard');
      // The ROI documents behind the project list are more detailed than the
      // dashboard summary, so they win; the dashboard only adds crops they lack.
      const seedIds = new Set(SEED_PROJECTS.map((p) => p.id));
      const extra = parsed.filter((p) => !seedIds.has(p.id) && !SEED_PROJECTS.some((s) => s.name.toLowerCase().startsWith(p.name.split(' ')[0].toLowerCase())));
      projects = [...SEED_PROJECTS, ...extra];
    } else {
      const parsed = rows.map((r) => rowToProject(r, seedById.get((r.id || '').toLowerCase()))).filter((p): p is Project => p !== null);
      if (rows.length - parsed.length > 0) warnings.push(`${rows.length - parsed.length} project row(s) skipped (missing required columns)`);
      if (!parsed.length) throw new Error('Projects sheet has no valid rows');
      projects = parsed;
    }
  }

  // The estate offers livestock and aquaculture only; other rows in the sheet are ignored.
  projects = projects.filter((p) => ESTATE_CATEGORY.test(p.category));
  if (!projects.length) throw new Error('The sheet has no livestock or aquaculture projects');

  let plots = SEED_PLOTS;
  if (urls.plotsUrl) {
    const rows = await fetchCsv(toCsvUrl(urls.plotsUrl));
    const parsed = rows.map(rowToPlot).filter((p): p is Plot => p !== null);
    if (rows.length - parsed.length > 0) warnings.push(`${rows.length - parsed.length} plot row(s) skipped`);
    if (parsed.length) plots = parsed.sort((a, b) => a.acres - b.acres);
  }

  return { projects, plots, warnings };
}
