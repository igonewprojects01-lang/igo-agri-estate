import { M_TO_FT } from '../data/estatePlan';
import { INFRA_RESERVE_PCT, SQFT_PER_ACRE } from '../data/projectsData';
import type { LayoutResult, PlacedUnit, Plot, Project, Rect, Selections, SiteGeometry } from '../types';

/**
 * Plot planning on the exact plot boundary.
 *
 * Every plot is turned into a polygon in "plan" feet: x along the road frontage,
 * y into the plot (y = 0 at the frontage). 12% of the area along the frontage is
 * kept for the farm road and utility pad. The rest is rasterised into a 1-ft grid
 * of usable cells (inside the boundary, at least the setback away from it); units
 * are then placed bottom-left first (front to back, left to right) on that grid,
 * keeping a service aisle between them, and rotated 90° when that fits better.
 */

type V = [number, number];
const ASPECT = 1.5;
const SETBACK_FT = 3;
const AISLE_FT = 4;
const CELL = 1; // ft

/* ───────────── polygon helpers ───────────── */
export function polyArea(p: V[]) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[(i + 1) % p.length];
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a) / 2;
}

export function pointInPoly(x: number, y: number, p: V[]) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToSeg(x: number, y: number, a: V, b: V) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
  return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
}

function distToBoundary(x: number, y: number, p: V[]) {
  let d = Infinity;
  for (let i = 0; i < p.length; i++) d = Math.min(d, distToSeg(x, y, p[i], p[(i + 1) % p.length]));
  return d;
}

/** Part of the polygon with y ≤ t (Sutherland–Hodgman against one half-plane). */
export function clipBelow(p: V[], t: number): V[] {
  const out: V[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const ain = a[1] <= t;
    const bin = b[1] <= t;
    if (ain) out.push(a);
    if (ain !== bin) {
      const k = (t - a[1]) / (b[1] - a[1]);
      out.push([a[0] + k * (b[0] - a[0]), t]);
    }
  }
  return out;
}

/* ───────────── site ───────────── */
interface Grid {
  nx: number;
  ny: number;
  /** 1 = blocked (outside, setback, farm-road strip) */
  blocked: Uint8Array;
  freeCells: number;
}

interface SiteData {
  site: SiteGeometry;
  grid: Grid;
  shapes: Map<number, { w: number; d: number }>;
}

const siteCache = new WeakMap<Plot, SiteData>();

function localPolygon(plot: Plot): { poly: V[]; frontY: number; frame?: SiteGeometry['frame']; north: V } {
  if (plot.polygon && plot.frame) {
    const { origin, ux, uy } = plot.frame;
    const raw: V[] = plot.polygon.map(([x, y]) => {
      const dx = x - origin[0];
      const dy = y - origin[1];
      return [(dx * ux[0] + dy * ux[1]) * M_TO_FT, (dx * uy[0] + dy * uy[1]) * M_TO_FT];
    });
    const minX = Math.min(...raw.map((v) => v[0]));
    const minY = Math.min(...raw.map((v) => v[1]));
    return {
      poly: raw.map(([x, y]) => [x - minX, y - minY]),
      frontY: -minY,
      frame: { ...plot.frame, shift: [minX, minY] },
      north: [ux[1], uy[1]],
    };
  }
  const total = plot.sqft ?? plot.acres * SQFT_PER_ACRE;
  const w = plot.widthFt ?? Math.sqrt(total * ASPECT);
  const d = plot.depthFt ?? total / w;
  return { poly: [[0, 0], [w, 0], [w, d], [0, d]], frontY: 0, north: [0, 1] };
}

function siteData(plot: Plot): SiteData {
  const hit = siteCache.get(plot);
  if (hit) return hit;
  const { poly, frontY, frame, north } = localPolygon(plot);
  const W = Math.max(...poly.map((v) => v[0]));
  const D = Math.max(...poly.map((v) => v[1]));
  const totalSqft = polyArea(poly);
  const infraSqft = totalSqft * (INFRA_RESERVE_PCT / 100);

  // farm-road strip: the slice along the frontage holding 12% of the area
  let lo = 0;
  let hi = D;
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (polyArea(clipBelow(poly, mid)) < infraSqft) lo = mid;
    else hi = mid;
  }
  const t = (lo + hi) / 2;
  const infraPolygon = clipBelow(poly, t);

  // usable-cell grid
  const nx = Math.ceil(W / CELL);
  const ny = Math.ceil(D / CELL);
  const blocked = new Uint8Array(nx * ny);
  let freeCells = 0;
  let bx0 = Infinity;
  let by0 = Infinity;
  let bx1 = -Infinity;
  let by1 = -Infinity;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const cx = (i + 0.5) * CELL;
      const cy = (j + 0.5) * CELL;
      const ok = cy >= t + SETBACK_FT && pointInPoly(cx, cy, poly) && distToBoundary(cx, cy, poly) >= SETBACK_FT + CELL * 0.5;
      if (ok) {
        freeCells++;
        bx0 = Math.min(bx0, i);
        by0 = Math.min(by0, j);
        bx1 = Math.max(bx1, i + 1);
        by1 = Math.max(by1, j + 1);
      } else blocked[j * nx + i] = 1;
    }

  // edges with surveyed lengths
  const edges = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    return { a, b, lengthFt: Math.hypot(b[0] - a[0], b[1] - a[1]), front: Math.abs(a[1] - frontY) < 0.5 && Math.abs(b[1] - frontY) < 0.5 };
  });
  const frontEdge = edges.filter((e) => e.front).sort((p, q) => q.lengthFt - p.lengthFt)[0] ?? edges[0];
  const gate: V = [(frontEdge.a[0] + frontEdge.b[0]) / 2, frontY];

  // utility pad (borewell, tank, solar) inside the strip, at the far end from the gate
  const ix = infraPolygon.map((v) => v[0]);
  const infraBox: Rect = { x: Math.min(...ix), y: 0, w: Math.max(...ix) - Math.min(...ix), d: t };
  const ud = Math.max(4, Math.min(16, t - 2));
  const uw = Math.max(8, Math.min(30, infraBox.w * 0.3));
  let utility: Rect = { x: infraBox.x + infraBox.w - uw - 1, y: Math.max(0.5, (t - ud) / 2), w: uw, d: ud };
  const inStrip = (r: Rect) =>
    [
      [r.x, r.y],
      [r.x + r.w, r.y],
      [r.x, r.y + r.d],
      [r.x + r.w, r.y + r.d],
    ].every(([x, y]) => pointInPoly(x, y, poly) && y <= t + 0.01);
  for (let k = 0; k < 200 && !inStrip(utility); k++) utility = { ...utility, x: utility.x - 1 };
  if (gate[0] > utility.x - 4 && gate[0] < utility.x + uw + 4) utility = { ...utility, x: Math.max(infraBox.x + 1, gate[0] - uw - 8) };

  const site: SiteGeometry = {
    totalSqft,
    widthFt: W,
    depthFt: D,
    infraSqft,
    infra: infraBox,
    road: infraBox,
    utility,
    buildable: freeCells ? { x: bx0 * CELL, y: by0 * CELL, w: (bx1 - bx0) * CELL, d: (by1 - by0) * CELL } : { x: 0, y: t, w: W, d: 0 },
    setbackFt: SETBACK_FT,
    aisleFt: AISLE_FT,
    polygon: poly,
    infraPolygon,
    edges,
    gate,
    north,
    frame,
  };
  const data: SiteData = { site, grid: { nx, ny, blocked, freeCells }, shapes: new Map() };
  siteCache.set(plot, data);
  return data;
}

export function buildSite(plot: Plot): SiteGeometry {
  return siteData(plot).site;
}

/* ───────────── packer ───────────── */
interface Unit {
  projectId: string;
  index: number;
  /** preferred orientation: w along the frontage */
  w: number;
  d: number;
}

/** Running totals of blocked cells, so any rectangle can be checked in one step. Only rows from `j0` on are worked out again. */
function totals(P: Int32Array, blocked: Uint8Array, nx: number, ny: number, j0 = 0) {
  for (let j = j0; j < ny; j++) {
    let row = 0;
    for (let i = 0; i < nx; i++) {
      row += blocked[j * nx + i];
      P[(j + 1) * (nx + 1) + i + 1] = P[j * (nx + 1) + i + 1] + row;
    }
  }
}

/** Places `units` bottom-left first. `fixed` units already on the plot keep their spot and their aisle. `alike` units are all the same size, so the first miss ends the search. */
function packOnGrid(sd: SiteData, units: Unit[], fixed: PlacedUnit[] = [], alike = false) {
  const { nx, ny } = sd.grid;
  const blocked = sd.grid.blocked.slice();
  const a = Math.ceil(AISLE_FT / CELL);
  const block = (i0: number, j0: number, cw: number, ch: number) => {
    for (let j = Math.max(0, j0 - a); j < Math.min(ny, j0 + ch + a); j++) for (let i = Math.max(0, i0 - a); i < Math.min(nx, i0 + cw + a); i++) blocked[j * nx + i] = 1;
  };
  for (const u of fixed) block(Math.round(u.x / CELL), Math.round(u.y / CELL), Math.ceil(u.w / CELL - 1e-6), Math.ceil(u.d / CELL - 1e-6));
  const P = new Int32Array((nx + 1) * (ny + 1));
  totals(P, blocked, nx, ny);
  const sum = (i: number, j: number, w: number, h: number) => {
    const s = nx + 1;
    return P[(j + h) * s + i + w] - P[j * s + i + w] - P[(j + h) * s + i] + P[j * s + i];
  };
  const sorted = [...units].sort((a, c) => c.w * c.d - a.w * a.d || a.projectId.localeCompare(c.projectId) || a.index - c.index);
  const placed: PlacedUnit[] = [];
  const unplaced: { projectId: string; index: number }[] = [];

  // Units of one size fill the plot from front to back, so each search goes on where the last one ended.
  const from = [0, 0];
  let prev: Unit | null = null;
  for (const u of sorted) {
    if (prev?.w !== u.w || prev.d !== u.d) from[0] = from[1] = 0;
    prev = u;
    let best: { i: number; j: number; w: number; d: number; rotated: boolean } | null = null;
    const orients = [
      { w: u.w, d: u.d, rotated: false },
      { w: u.d, d: u.w, rotated: true },
    ];
    for (let k = 0; k < 2; k++) {
      const o = orients[k];
      if (o.rotated && Math.abs(o.w - o.d) < 1e-6) break;
      const cw = Math.ceil(o.w / CELL - 1e-6);
      const ch = Math.ceil(o.d / CELL - 1e-6);
      if (cw > nx || ch > ny) continue;
      let found: { i: number; j: number } | null = null;
      let j = Math.floor(from[k] / nx);
      let i = from[k] % nx;
      search: for (; j + ch <= ny; j++, i = 0) {
        if (best && j > best.j) break;
        for (; i + cw <= nx; i++) {
          if (sum(i, j, cw, ch) === 0) {
            found = { i, j };
            break search;
          }
        }
      }
      from[k] = j * nx + (found ? found.i : 0);
      if (found && (!best || found.j < best.j || (found.j === best.j && found.i < best.i))) best = { ...found, ...o };
    }
    if (!best) {
      unplaced.push({ projectId: u.projectId, index: u.index });
      if (alike) break;
      continue;
    }
    const cw = Math.ceil(best.w / CELL - 1e-6);
    const ch = Math.ceil(best.d / CELL - 1e-6);
    block(best.i, best.j, cw, ch);
    totals(P, blocked, nx, ny, Math.max(0, best.j - a));
    placed.push({ key: `${u.projectId}-${u.index}`, projectId: u.projectId, index: u.index, rotated: best.rotated, x: best.i * CELL, y: best.j * CELL, w: best.w, d: best.d });
  }
  return { placed, unplaced };
}

/** Module shape (same area) that fits the most modules on this plot's real boundary. */
function moduleShape(sd: SiteData, area: number) {
  const key = Math.round(area);
  const hit = sd.shapes.get(key);
  if (hit) return hit;
  const maxN = Math.min(40, Math.floor(sd.grid.freeCells / area) + 1);
  const W = sd.site.buildable.w;
  let best = { w: Math.sqrt(area * 2), d: Math.sqrt(area / 2), n: -1, skew: Infinity };
  for (let w = 20; w <= Math.max(20, Math.min(W, 110)); w += 2) {
    const d = area / w;
    const units: Unit[] = Array.from({ length: maxN }, (_, i) => ({ projectId: 'm', index: i, w, d }));
    const n = packOnGrid(sd, units).placed.length;
    const skew = Math.abs(Math.log(w / d) - Math.log(2));
    if (n > best.n || (n === best.n && skew < best.skew)) best = { w, d, n, skew };
  }
  const shape = { w: best.w, d: best.d };
  sd.shapes.set(key, shape);
  return shape;
}

function expand(sd: SiteData, selections: Selections, projects: Map<string, Project>, moduleWidth?: number): Unit[] {
  const units: Unit[] = [];
  for (const [projectId, qty] of Object.entries(selections)) {
    const p = projects.get(projectId);
    if (!p || qty <= 0) continue;
    let w = Math.max(p.widthFt, p.depthFt);
    let d = Math.min(p.widthFt, p.depthFt);
    if (p.areaModule) {
      const area = p.widthFt * p.depthFt;
      if (moduleWidth) ({ w, d } = { w: moduleWidth, d: area / moduleWidth });
      else ({ w, d } = moduleShape(sd, area));
    }
    for (let i = 0; i < qty; i++) units.push({ projectId, index: i, w, d });
  }
  return units;
}

function toResult(site: SiteGeometry, placed: PlacedUnit[], unplaced: LayoutResult['unplaced']): LayoutResult {
  const footprintSqft = placed.reduce((s, u) => s + u.w * u.d, 0);
  const allocatedSqft = site.infraSqft + footprintSqft;
  return {
    site,
    placed,
    unplaced,
    fits: unplaced.length === 0,
    footprintSqft,
    allocatedSqft,
    freeSqft: Math.max(0, site.totalSqft - allocatedSqft),
    utilizationPct: (allocatedSqft / site.totalSqft) * 100,
  };
}

/**
 * Arrangements to keep, looked up by the very selections object the store holds.
 * Trial selections (does one more fit?) are new objects, so they are always packed afresh.
 */
const keptLayouts = new WeakMap<Selections, { plot: Plot; projects: Project[]; layout: LayoutResult }>();

/**
 * Call when a plot's selections change from `prev` to `next`: units that remain keep their
 * place and only the new ones are fitted in around them. If the new units need the others to
 * move, nothing is recorded and the plot is packed afresh.
 */
export function keepArrangement(plot: Plot, projects: Project[], prev: Selections, next: Selections) {
  const stay = computeLayout(plot, projects, prev).placed.filter((u) => u.index < (next[u.projectId] ?? 0));
  const keys = new Set(stay.map((u) => u.key));
  const sd = siteData(plot);
  const fresh = expand(sd, next, new Map(projects.map((p) => [p.id, p]))).filter((u) => !keys.has(`${u.projectId}-${u.index}`));
  const res = packOnGrid(sd, fresh, stay);
  if (!res.unplaced.length) keptLayouts.set(next, { plot, projects, layout: toResult(sd.site, [...stay, ...res.placed], []) });
}

const layoutCache = new WeakMap<Project[], WeakMap<Plot, Map<string, LayoutResult>>>();

export function computeLayout(plot: Plot, projects: Project[], selections: Selections): LayoutResult {
  const kept = keptLayouts.get(selections);
  if (kept && kept.plot === plot && kept.projects === projects) return kept.layout;
  const key = Object.entries(selections)
    .filter(([, q]) => q > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, q]) => `${id}:${q}`)
    .join(',');
  let byPlot = layoutCache.get(projects);
  if (!byPlot) layoutCache.set(projects, (byPlot = new WeakMap()));
  let cache = byPlot.get(plot);
  if (!cache) byPlot.set(plot, (cache = new Map()));
  const hit = cache.get(key);
  if (hit) return hit;

  const sd = siteData(plot);
  const site = sd.site;
  const map = new Map(projects.map((p) => [p.id, p]));
  const units = expand(sd, selections, map);
  let { placed, unplaced } = packOnGrid(sd, units);

  // Modules have a flexible shape: when units are left out, try other module shapes
  // (unless the units clearly need more cells than the plot has).
  const hasModules = Object.entries(selections).some(([id, q]) => q > 0 && map.get(id)?.areaModule);
  const need = units.reduce((s, u) => s + Math.ceil(u.w) * Math.ceil(u.d), 0);
  if (unplaced.length && hasModules && need <= sd.grid.freeCells) {
    for (let w = 20; w <= Math.min(site.buildable.w, 110) && unplaced.length; w += 4) {
      const trial = packOnGrid(sd, expand(sd, selections, map, w));
      if (trial.unplaced.length < unplaced.length) ({ placed, unplaced } = trial);
    }
  }

  const result = toResult(site, placed, unplaced);
  if (cache.size > 600) cache.clear();
  cache.set(key, result);
  return result;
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
 * modules from the most-used project first — until it fits.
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

/**
 * How many more units of `projectId` can be added: first around the units that are there, then,
 * if rearranging the plot makes room for even more, those too.
 */
export function maxAdditional(plot: Plot, projects: Project[], selections: Selections, projectId: string, cap = 40): number {
  const base = selections[projectId] ?? 0;
  const sd = siteData(plot);
  const extra = expand(sd, { [projectId]: cap }, new Map(projects.map((p) => [p.id, p])));
  let n = packOnGrid(sd, extra, computeLayout(plot, projects, selections).placed, true).placed.length;
  while (n < cap && fits(plot, projects, { ...selections, [projectId]: base + n + 1 })) n++;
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
