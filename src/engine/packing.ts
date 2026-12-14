import { INFRA_RESERVE_PCT, SQFT_PER_ACRE } from '../data/projectsData';
import type { LayoutResult, PlacedUnit, Plot, Project, Rect, Selections, SiteGeometry } from '../types';

const EPS = 0.01;
/** Plot proportions when a plot has no surveyed shape: width : depth = 3 : 2 */
const ASPECT = 1.5;
const SETBACK_FT = 3;
const AISLE_FT = 4;

/** Rectangular site geometry with the 12% infrastructure reserve along the road frontage. */
export function buildSite(plot: Plot): SiteGeometry {
  const totalSqft = plot.sqft ?? plot.acres * SQFT_PER_ACRE;
  const widthFt = plot.widthFt ?? Math.sqrt(totalSqft * ASPECT);
  const depthFt = plot.depthFt ?? totalSqft / widthFt;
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

/**
 * Shape for fixed-area crop modules on this site: the width × depth (same area)
 * that lets the most modules sit in the buildable area in a simple grid.
 */
export function moduleShape(site: SiteGeometry, areaSqft: number): { w: number; d: number } {
  const b = site.buildable;
  const a = site.aisleFt;
  let best = { w: Math.sqrt(areaSqft * 2), d: Math.sqrt(areaSqft / 2), n: -1, skew: Infinity };
  for (let w = 20; w <= Math.max(20, b.w); w += 0.25) {
    const d = areaSqft / w;
    if (w > b.w + EPS || d > b.d + EPS) continue;
    const n = Math.floor((b.w + a + EPS) / (w + a)) * Math.floor((b.d + a + EPS) / (d + a));
    const skew = Math.abs(Math.log(w / d) - Math.log(2));
    if (n > best.n || (n === best.n && skew < best.skew)) best = { w, d, n, skew };
  }
  return { w: best.w, d: best.d };
}

/** `moduleWidth` overrides the module width (depth follows from its area). */
function expand(selections: Selections, projects: Map<string, Project>, site: SiteGeometry, moduleWidth?: number): Unit[] {
  const units: Unit[] = [];
  const shapes = new Map<number, { w: number; d: number }>();
  for (const [projectId, qty] of Object.entries(selections)) {
    const p = projects.get(projectId);
    if (!p || qty <= 0) continue;
    let w = p.widthFt;
    let d = p.depthFt;
    if (p.areaModule) {
      const area = Math.round(w * d * 100) / 100;
      if (moduleWidth) {
        w = moduleWidth;
        d = area / moduleWidth;
      } else {
        if (!shapes.has(area)) shapes.set(area, moduleShape(site, area));
        ({ w, d } = shapes.get(area)!);
      }
    }
    // Area modules keep the orientation moduleShape chose (w along the frontage);
    // fixed units are laid long side along the frontage first.
    const long = p.areaModule ? w : Math.max(w, d);
    const short = p.areaModule ? d : Math.min(w, d);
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
    // First orientation that fits (the preferred one), else the rotated one.
    const candidates = orients.filter((o) => o.w <= b.w + EPS && y + o.d <= b.d + EPS);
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
  let { placed, unplaced } = packUnits(site, expand(selections, map, site));
  // Crop modules have a flexible shape. When the grid-optimal shape leaves units out
  // (e.g. next to a goat shed or mushroom room), try other module shapes.
  const hasModules = Object.entries(selections).some(([id, q]) => q > 0 && map.get(id)?.areaModule);
  if (unplaced.length && hasModules) {
    const b = site.buildable;
    for (let w = 20; w <= b.w + EPS && unplaced.length; w += 1) {
      const trial = packUnits(site, expand(selections, map, site, Math.min(w, b.w)));
      if (trial.unplaced.length < unplaced.length) ({ placed, unplaced } = trial);
    }
  }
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

/** True when one unit of the project fits on the bare plot (so "no room" means the plot is full, not too small). */
export function fitsOnEmpty(plot: Plot, projects: Project[], projectId: string): boolean {
  return fits(plot, projects, { [projectId]: 1 });
}

/**
 * Frees space for one more unit of `projectId` by taking out other units —
 * crop modules from the most-planted crop first — until it fits.
 * Returns null when it cannot fit even on the bare plot.
 */
export function makeRoomFor(plot: Plot, projects: Project[], selections: Selections, projectId: string) {
  if (!fitsOnEmpty(plot, projects, projectId)) return null;
  const map = new Map(projects.map((p) => [p.id, p]));
  const next: Selections = { ...selections, [projectId]: (selections[projectId] ?? 0) + 1 };
  const removed: Record<string, number> = {};
  while (!fits(plot, projects, next)) {
    const candidates = Object.entries(next)
      .filter(([id, q]) => id !== projectId && q > 0)
      .sort(([a, qa], [b, qb]) => Number(Boolean(map.get(b)?.areaModule)) - Number(Boolean(map.get(a)?.areaModule)) || qb - qa);
    if (!candidates.length) {
      // Only units of this same project remain: drop the extra unit instead.
      next[projectId] -= 1;
      break;
    }
    const [id] = candidates[0];
    next[id] -= 1;
    if (next[id] <= 0) delete next[id];
    removed[id] = (removed[id] ?? 0) + 1;
  }
  // Put back whatever still fits around the new unit, so only the space it needs is given up.
  for (const id of Object.keys(removed)) {
    while (removed[id] > 0) {
      const trial = { ...next, [id]: (next[id] ?? 0) + 1 };
      if (!fits(plot, projects, trial)) break;
      next[id] = trial[id];
      removed[id] -= 1;
    }
    if (removed[id] === 0) delete removed[id];
  }
  return { selections: next, removed };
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
