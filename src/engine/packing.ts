import { INFRA_RESERVE_PCT, SQFT_PER_ACRE } from '../data/projectsData';
import type { LayoutResult, PlacedUnit, Plot, Project, Rect, Selections, SiteGeometry } from '../types';

const EPS = 0.01;
/** Plot proportions: width : depth = 3 : 2 */
const ASPECT = 1.5;
const SETBACK_FT = 5;
const AISLE_FT = 6;

/** Rectangular site geometry with the 12% infrastructure reserve along the entry frontage. */
export function buildSite(plot: Plot): SiteGeometry {
  const totalSqft = plot.acres * SQFT_PER_ACRE;
  const widthFt = Math.sqrt(totalSqft * ASPECT);
  const depthFt = totalSqft / widthFt;
  const infraSqft = totalSqft * (INFRA_RESERVE_PCT / 100);
  const infraDepth = infraSqft / widthFt;

  const infra: Rect = { x: 0, y: 0, w: widthFt, d: infraDepth };
  const roadDepth = infraDepth * 0.55;
  const road: Rect = { x: 0, y: 0, w: widthFt, d: roadDepth };
  const utility: Rect = { x: widthFt * 0.7, y: roadDepth, w: widthFt * 0.3, d: infraDepth - roadDepth };

  const buildable: Rect = {
    x: SETBACK_FT,
    y: infraDepth + SETBACK_FT,
    w: widthFt - SETBACK_FT * 2,
    d: depthFt - infraDepth - SETBACK_FT * 2,
  };

  return { totalSqft, widthFt, depthFt, infraSqft, infra, road, utility, buildable, setbackFt: SETBACK_FT, aisleFt: AISLE_FT };
}

interface Unit {
  projectId: string;
  index: number;
  long: number;
  short: number;
}

interface Shelf {
  y: number;
  h: number;
  x: number;
}

function expand(selections: Selections, projects: Map<string, Project>): Unit[] {
  const units: Unit[] = [];
  for (const [projectId, qty] of Object.entries(selections)) {
    const p = projects.get(projectId);
    if (!p || qty <= 0) continue;
    const long = Math.max(p.widthFt, p.depthFt);
    const short = Math.min(p.widthFt, p.depthFt);
    for (let i = 0; i < qty; i++) units.push({ projectId, index: i, long, short });
  }
  return units;
}

/**
 * First-Fit Decreasing-Height shelf packing.
 * Units are laid left→right in rows (shelves) with service aisles between them,
 * rotated 90° when that is the only way to fit. Deterministic → stable layouts.
 */
export function packUnits(site: SiteGeometry, units: Unit[]) {
  const b = site.buildable;
  const aisle = site.aisleFt;
  const sorted = [...units].sort((a, c) => c.short - a.short || c.long - a.long || a.projectId.localeCompare(c.projectId) || a.index - c.index);

  const shelves: Shelf[] = [];
  const placed: PlacedUnit[] = [];
  const unplaced: { projectId: string; index: number }[] = [];

  for (const u of sorted) {
    const orients = [
      { w: u.long, d: u.short, rotated: false },
      { w: u.short, d: u.long, rotated: true },
    ];
    let done = false;

    for (const s of shelves) {
      for (const o of orients) {
        if (o.d <= s.h + EPS && s.x + o.w <= b.w + EPS) {
          placed.push({ key: `${u.projectId}-${u.index}`, projectId: u.projectId, index: u.index, rotated: o.rotated, x: b.x + s.x, y: b.y + s.y, w: o.w, d: o.d });
          s.x += o.w + aisle;
          done = true;
          break;
        }
      }
      if (done) break;
    }
    if (done) continue;

    const last = shelves[shelves.length - 1];
    const y = last ? last.y + last.h + aisle : 0;
    const candidates = orients.filter((o) => o.w <= b.w + EPS && y + o.d <= b.d + EPS).sort((a, c) => a.d - c.d);
    const o = candidates[0];
    if (!o) {
      unplaced.push({ projectId: u.projectId, index: u.index });
      continue;
    }
    shelves.push({ y, h: o.d, x: o.w + aisle });
    placed.push({ key: `${u.projectId}-${u.index}`, projectId: u.projectId, index: u.index, rotated: o.rotated, x: b.x, y: b.y + y, w: o.w, d: o.d });
  }

  return { placed, unplaced };
}

export function computeLayout(plot: Plot, projects: Project[], selections: Selections): LayoutResult {
  const site = buildSite(plot);
  const map = new Map(projects.map((p) => [p.id, p]));
  const { placed, unplaced } = packUnits(site, expand(selections, map));
  const footprintSqft = placed.reduce((s, u) => s + u.w * u.d, 0);
  const allocatedSqft = site.infraSqft + footprintSqft;
  const freeSqft = Math.max(0, site.totalSqft - allocatedSqft);
  return {
    site,
    placed,
    unplaced,
    fits: unplaced.length === 0,
    footprintSqft,
    allocatedSqft,
    freeSqft,
    utilizationPct: (allocatedSqft / site.totalSqft) * 100,
  };
}

export function fits(plot: Plot, projects: Project[], selections: Selections): boolean {
  return computeLayout(plot, projects, selections).fits;
}

/** How many more units of `projectId` can be added on top of the current selections. */
export function maxAdditional(plot: Plot, projects: Project[], selections: Selections, projectId: string, cap = 40): number {
  let n = 0;
  const base = selections[projectId] ?? 0;
  while (n < cap) {
    const next = { ...selections, [projectId]: base + n + 1 };
    if (!fits(plot, projects, next)) break;
    n++;
  }
  return n;
}

/**
 * Greedily adds the desired units in priority order, keeping only what physically fits.
 * Returns the fitted selections and what had to be skipped.
 */
export function fitSelections(plot: Plot, projects: Project[], desired: [string, number][]) {
  const result: Selections = {};
  const skipped: { projectId: string; count: number }[] = [];
  const known = new Set(projects.map((p) => p.id));
  for (const [projectId, qty] of desired) {
    if (!known.has(projectId)) continue;
    for (let q = 0; q < qty; q++) {
      const trial = { ...result, [projectId]: (result[projectId] ?? 0) + 1 };
      if (fits(plot, projects, trial)) {
        result[projectId] = trial[projectId];
      } else {
        skipped.push({ projectId, count: qty - q });
        break;
      }
    }
  }
  return { selections: result, skipped };
}
