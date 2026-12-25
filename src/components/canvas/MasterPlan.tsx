import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject } from 'react';
import { ESTATE_BOREWELL, ESTATE_BOUNDS, ESTATE_ENTRY, ESTATE_ROADS, M_TO_FT } from '../../data/estatePlan';
import { pointInPoly } from '../../engine/packing';
import { useProjectMap } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { LayoutResult, ModelKey, PlacedUnit, Plot, Project } from '../../types';
import { useEstatePlacements } from './estateGeometry';

/*
 * The map is a stack of layers, so nothing is drawn twice:
 *   land and trees (painted once) · plots · units · labels.
 * Goats, fish, the tractor, birds and cloud shadows are small pictures that only slide or turn.
 * The browser moves those on the graphics card, without repainting the map or running any script.
 */

type V = [number, number];
/** Plan metres (y north) → SVG (y down) */
const pts = (poly: V[]) => poly.map(([x, y]) => `${x},${-y}`).join(' ');

const PAD = 3.5;
const HOME: number[] = [ESTATE_BOUNDS.minX - PAD, -ESTATE_BOUNDS.maxY - PAD, ESTATE_BOUNDS.maxX - ESTATE_BOUNDS.minX + PAD * 2, ESTATE_BOUNDS.maxY - ESTATE_BOUNDS.minY + PAD * 2];

const segDist = (x: number, y: number, a: V, b: V) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
};
const polyDist = (x: number, y: number, p: V[]) => Math.min(...p.map((a, i) => segDist(x, y, a, p[(i + 1) % p.length])));

/** Estate metres of a point in the plot's own plan (ft). */
function toEstate(layout: LayoutResult, x: number, y: number): V {
  const f = layout.site.frame!;
  const lx = (x + f.shift[0]) / M_TO_FT;
  const ly = (y + f.shift[1]) / M_TO_FT;
  return [f.origin[0] + lx * f.ux[0] + ly * f.uy[0], f.origin[1] + lx * f.ux[1] + ly * f.uy[1]];
}

/* ───────────── name tags ───────────── */
/** A unit as a turned box: its centre, half sizes and the direction of its long side. */
interface Box {
  x: number;
  y: number;
  a: number;
  b: number;
  ux: number;
  uy: number;
}
function boxOf(layout: LayoutResult, u: PlacedUnit): Box {
  const f = layout.site.frame!;
  const [x, y] = toEstate(layout, u.x + u.w / 2, u.y + u.d / 2);
  return { x, y, a: u.w / 2 / M_TO_FT, b: u.d / 2 / M_TO_FT, ux: f.ux[0], uy: f.ux[1] };
}
/** Distance from a point to the box, below zero inside it. */
function boxDist(b: Box, x: number, y: number) {
  const px = Math.abs((x - b.x) * b.ux + (y - b.y) * b.uy) - b.a;
  const py = Math.abs((y - b.y) * b.ux - (x - b.x) * b.uy) - b.b;
  return px > 0 || py > 0 ? Math.hypot(Math.max(px, 0), Math.max(py, 0)) : Math.max(px, py);
}
/** Does a tag of half-size hw × hh centred on (x, y) touch the box? */
function touches(b: Box, x: number, y: number, hw: number, hh: number) {
  const [dx, dy] = [b.x - x, b.y - y];
  const [c, s] = [Math.abs(b.ux), Math.abs(b.uy)];
  return (
    Math.abs(dx) < hw + b.a * c + b.b * s &&
    Math.abs(dy) < hh + b.a * s + b.b * c &&
    Math.abs(dx * b.ux + dy * b.uy) < b.a + hw * c + hh * s &&
    Math.abs(dy * b.ux - dx * b.uy) < b.b + hw * s + hh * c
  );
}

/** The clearest spot inside the plot for a tag of half-size hw × hh. */
function clearSpot(poly: V[], boxes: Box[], hw: number, hh: number): V {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best: V = [(x0 + x1) / 2, (y0 + y1) / 2];
  let score = -Infinity;
  for (let i = 1; i < 24; i++)
    for (let j = 1; j < 24; j++) {
      const x = x0 + ((x1 - x0) * i) / 24;
      const y = y0 + ((y1 - y0) * j) / 24;
      if (!pointInPoly(x, y, poly)) continue;
      let s = polyDist(x, y, poly);
      for (const b of boxes) {
        s = Math.min(s, boxDist(b, x, y));
        if (touches(b, x, y, hw, hh)) s -= 20;
      }
      for (const a of [-1, 0, 1]) for (const b of [-1, 1]) if (!pointInPoly(x + a * hw, y + b * hh, poly)) s -= 6;
      s -= Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2) * 0.02;
      if (s > score) {
        score = s;
        best = [x, y];
      }
    }
  return best;
}

const spots = new WeakMap<object, Map<string, V>>();
const remember = (owner: object, key: string, make: () => V) => {
  let known = spots.get(owner);
  if (!known) spots.set(owner, (known = new Map()));
  let at = known.get(key);
  if (!at) known.set(key, (at = make()));
  return at;
};
/** Where a plot's name tag goes. It moves only when a unit needs the place, and is remembered per arrangement. */
function labelSpot(layout: LayoutResult, poly: V[], boxes: Box[], hw: number, hh: number): V {
  const key = `${hw.toFixed(2)}|${hh.toFixed(2)}`;
  const home = remember(poly, key, () => clearSpot(poly, [], hw, hh));
  return boxes.some((b) => touches(b, home[0], home[1], hw, hh)) ? remember(layout, key, () => clearSpot(poly, boxes, hw, hh)) : home;
}

interface Tag {
  numberOnly: boolean;
  main: number;
  sub: number;
  w: number;
  h: number;
}
/** Tags are sized from the drawing's real scale (pixels per metre), so they read at any window size. */
function tagSize(scale: number): Tag {
  if (scale < 2.1) {
    const r = 11.5 / scale;
    return { numberOnly: true, main: 14 / scale, sub: 0, w: r * 2, h: r * 2 };
  }
  const main = Math.max(3.1, 13 / scale);
  const sub = Math.max(2.2, 11.5 / scale);
  const w = Math.max(main * 3.2, sub * 4.1) + 2.6;
  const k = Math.min(1, 21 / w); // the narrowest plot is 22 m wide
  return { numberOnly: false, main: main * k, sub: sub * k, w: w * k, h: (main * 1.15 + sub * 1.15 + 2) * k };
}

/* ───────────── one unit from above, in feet inside a w × d box ───────────── */
const COATS = ['#FFFDF6', '#6B4630', '#F2E8D6'];
const HEADS = ['#FFFDF6', '#6B4630', '#4A3326'];

const Drawing = ({ w, d, className, style, children }: { w: number; d: number; className?: string; style?: CSSProperties; children: React.ReactNode }) => (
  <svg width={w} height={d} viewBox={`0 0 ${w} ${d}`} className={`absolute left-0 top-0 overflow-visible ${className ?? ''}`} style={style}>
    {children}
  </svg>
);

function GoatTop({ w, d }: { w: number; d: number }) {
  const shed = d * 0.55;
  return (
    <>
      <Drawing w={w} d={d}>
        <rect width={w} height={d} rx={1} fill="#C9B384" />
        <rect width={w} height={shed / 2} fill="#A8493A" />
        <rect y={shed / 2} width={w} height={shed / 2} fill="#C4604D" />
        <path d={`M0 ${shed / 2}H${w}`} stroke="#7F3329" strokeWidth={0.9} />
        <path d={Array.from({ length: 10 }, (_, i) => `M${(w / 10) * (i + 0.5)} 0V${shed}`).join('')} stroke="#7F3329" strokeOpacity={0.25} strokeWidth={0.4} />
        <rect x={0.6} y={shed} width={w - 1.2} height={d - shed - 0.6} fill="none" stroke="#6E5338" strokeWidth={0.7} strokeDasharray="2.4 1.2" />
      </Drawing>
      {[0, 1, 2].map((herd) => (
        <Drawing key={herd} w={w} d={d} className="map-graze" style={{ animationDelay: `${-herd * 3.1}s`, animationDuration: `${8 + herd * 2}s` }}>
          {[0, 3, 6].map((k) => {
            const i = herd + k;
            const x = 4 + ((i * 6.1) % (w - 8));
            const y = shed + 4 + ((i * 4.7) % (d - shed - 8));
            return (
              <g key={i}>
                <ellipse cx={x} cy={y} rx={1.7} ry={0.95} fill={COATS[(i + herd) % 3]} />
                <circle cx={x + 1.9} cy={y - 0.2} r={0.7} fill={HEADS[(i + herd) % 3]} />
              </g>
            );
          })}
        </Drawing>
      ))}
    </>
  );
}

function CrabTop({ w, d, accent }: { w: number; d: number; accent: string }) {
  return (
    <Drawing w={w} d={d}>
      <rect width={w} height={d} rx={0.8} fill="#DDF1EE" stroke="#4A8790" strokeWidth={0.7} />
      {Array.from({ length: 24 }, (_, i) => {
        const [r, c] = [Math.floor(i / 8), i % 8];
        return <rect key={i} x={1.2 + (c * (w - 2.4)) / 8} y={1.1 + r * 2.9} width={(w - 2.4) / 8 - 0.4} height={2} rx={0.3} fill={(r + c) % 3 ? '#4FA3AE' : accent} />;
      })}
      <path d={`M0 ${d}L${w * 0.45} 0h${w * 0.18}L${w * 0.18} ${d}z`} fill="#fff" opacity={0.28} />
    </Drawing>
  );
}

function TankTop({ w, d }: { w: number; d: number }) {
  const r = Math.min(w / 4, d / 2) * 0.82;
  const tanks = [w * 0.26, w * 0.74];
  return (
    <>
      <Drawing w={w} d={d}>
        <rect width={w} height={d} rx={1} fill="#D8D3C5" />
        {tanks.map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy={d / 2} r={r} fill="#1F6F8B" />
            <circle cx={cx} cy={d / 2} r={r * 0.88} fill="#56B4C4" />
            <circle cx={cx} cy={d / 2} r={r * 0.24} fill="none" stroke="#EAF7F6" strokeWidth={0.6} opacity={0.8} />
          </g>
        ))}
      </Drawing>
      {tanks.map((cx, k) => (
        <svg key={cx} width={r * 2} height={r * 2} viewBox={`${-r} ${-r} ${r * 2} ${r * 2}`} className="map-swim absolute" style={{ left: cx - r, top: d / 2 - r, animationDirection: k ? 'reverse' : 'normal' }}>
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx={r * 0.62} rx={0.5} ry={1.5} fill="#EAF2F4" transform={`rotate(${a})`} />
          ))}
        </svg>
      ))}
    </>
  );
}

function UnitTop({ model, w, d, accent }: { model: ModelKey; w: number; d: number; accent: string }) {
  const [long, short] = [Math.max(w, d), Math.min(w, d)];
  return (
    <div className="absolute left-0 top-0" style={{ width: long, height: short, transformOrigin: '0 0', transform: d > w ? `translate(${w}px, 0) rotate(90deg)` : undefined }}>
      {model === 'goat' ? <GoatTop w={long} d={short} /> : model === 'crab' ? <CrabTop w={long} d={short} accent={accent} /> : <TankTop w={long} d={short} />}
    </div>
  );
}

/** Pixels per metre, and where the plan's origin sits in the box. */
interface Frame {
  s: number;
  x: number;
  y: number;
}

const PlacedTop = memo(function PlacedTop({ layout, unit: u, project, frame, settled }: { layout: LayoutResult; unit: PlacedUnit; project: Project; frame: Frame; settled: MutableRefObject<boolean> }) {
  // Only units added while the map is open pop in and glow.
  const [fresh] = useState(() => settled.current);
  const f = layout.site.frame!;
  const [ex, ey] = toEstate(layout, u.x, u.y);
  const k = frame.s / M_TO_FT;
  const at = `matrix(${f.ux[0] * k}, ${-f.ux[1] * k}, ${f.uy[0] * k}, ${-f.uy[1] * k}, ${frame.x + ex * frame.s}, ${frame.y - ey * frame.s})`;
  return (
    <div className="absolute left-0 top-0" style={{ width: u.w, height: u.d, transformOrigin: '0 0', transform: at }}>
      <div className={`absolute inset-0 ${fresh ? 'map-pop' : ''}`}>
        <div className="absolute inset-0 rounded-[1px] bg-[#2A3526]/30" style={{ transform: 'translate(1.5px, -2px)' }} />
        <UnitTop model={project.model} w={u.w} d={u.d} accent={project.accent} />
        {fresh && <div className="map-glow absolute rounded-[1px]" style={{ inset: -1, border: '2px solid #FFF6D8' }} />}
      </div>
    </div>
  );
});

/* ───────────── land, painted once ───────────── */
/** Trees in the open land around the plots (fixed pattern). */
const TREES = (() => {
  const solid = [...ESTATE_ROADS] as V[][];
  const out: { x: number; y: number; r: number; c: string }[] = [];
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
  return (plots: V[][]) => {
    if (out.length) return out;
    for (let i = 0; i < 900 && out.length < 150; i++) {
      const x = -110 + rnd() * 320;
      const y = -40 + rnd() * 175;
      const r = 1.5 + rnd() * 1.9;
      if ([...solid, ...plots].some((p) => pointInPoly(x, y, p) || polyDist(x, y, p) < r + 1.6)) continue;
      if (Math.hypot(x - ESTATE_ENTRY.at[0], y - ESTATE_ENTRY.at[1]) < 13) continue;
      if (out.some((t) => Math.hypot(t.x - x, t.y - y) < (t.r + r) * 0.8)) continue;
      out.push({ x, y, r, c: ['#4E7F3B', '#5E9145', '#3F6E33', '#6C9C4C'][Math.floor(rnd() * 4)] });
    }
    return out;
  };
})();

const SHEET = { viewBox: HOME.join(' '), preserveAspectRatio: 'xMidYMid meet', className: 'absolute inset-0 h-full w-full overflow-visible' } as const;

const Land = memo(function Land({ plots }: { plots: V[][] }) {
  return (
    <svg {...SHEET} style={{ willChange: 'transform' }} aria-hidden>
      <defs>
        <linearGradient id="mp-land" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#A9C779" />
          <stop offset="1" stopColor="#7FA553" />
        </linearGradient>
        <pattern id="mp-rows" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(24)">
          <path d="M0 3H6" stroke="#6F9647" strokeWidth="1.1" strokeOpacity="0.35" />
        </pattern>
      </defs>
      <rect x={-260} y={-230} width={640} height={420} fill="url(#mp-land)" />
      <path d="M-260-230h260l-70 120h-190zM150-230h230v190L190-70zM-260 0l200-10-40 100-160 40zM140 30l240-60v220H120z" fill="url(#mp-rows)" />
      {ESTATE_ROADS.map((r, i) => (
        <polygon key={i} points={pts(r)} fill="#D9CDB0" stroke="#B7A985" strokeWidth={0.3} />
      ))}
      <path d="M2-20.3H98M120-18.9l24-6.6" stroke="#fff" strokeWidth={0.28} strokeDasharray="2 1.6" fill="none" opacity={0.9} />
      {TREES(plots).map((t, i) => (
        <g key={i}>
          <ellipse cx={t.x + t.r * 0.45} cy={-t.y + t.r * 0.5} rx={t.r} ry={t.r * 0.85} fill="#2F5427" opacity={0.28} />
          <circle cx={t.x} cy={-t.y} r={t.r} fill={t.c} />
          <circle cx={t.x - t.r * 0.28} cy={-t.y - t.r * 0.3} r={t.r * 0.5} fill="#A9CC78" opacity={0.4} />
        </g>
      ))}
    </svg>
  );
});

/* ───────────── the seven plots: click to choose, double-click for 3D ───────────── */
const PlotLand = memo(function PlotLand({ plot, layout, active }: { plot: Plot; layout: LayoutResult; active: boolean }) {
  const setPlot = useEstateStore((s) => s.setPlot);
  const setView = useEstateStore((s) => s.setView);
  const outline = pts(plot.polygon as V[]);
  return (
    <g
      className="map-plot cursor-pointer"
      onClick={() => setPlot(plot.id)}
      onDoubleClick={() => {
        setPlot(plot.id);
        setView('3d');
      }}
      data-testid={`mp-${plot.id}`}
    >
      <polygon points={outline} transform="translate(0.6 0.8)" fill="#2F5427" opacity={0.25} />
      <polygon points={outline} className={active ? 'map-on' : 'map-off'} stroke="#FBF7EA" strokeWidth={0.7} strokeLinejoin="round" />
      <polygon points={pts(layout.site.infraPolygon.map(([x, y]) => toEstate(layout, x, y)))} fill="#D9CDB0" opacity={0.75} />
    </g>
  );
});

/** Surveyed side lengths of the selected plot, where there is room to read them. */
function Sides({ poly, boxes, spot, tag, scale }: { poly: V[]; boxes: Box[]; spot: V; tag: Tag; scale: number }) {
  const size = Math.max(1.9, 10.5 / scale);
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < size * 4.4) return null;
    const [ex, ey] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let [nx, ny] = [-ey, ex];
    if (!pointInPoly((a[0] + b[0]) / 2 + nx * 0.5, (a[1] + b[1]) / 2 + ny * 0.5, poly)) [nx, ny] = [-nx, -ny];
    // the middle of the side if it is free, otherwise the nearest free place along it
    let at: V | null = null;
    for (const t of [0.5, 0.36, 0.64, 0.24, 0.76]) {
      const x = a[0] + ex * len * t + nx * size * 0.95;
      const y = a[1] + ey * len * t + ny * size * 0.95;
      const free = [-1, -0.5, 0, 0.5, 1].every((k) => {
        const [px, py] = [x + ex * size * 2 * k, y + ey * size * 2 * k];
        return pointInPoly(px, py, poly) && !(Math.abs(px - spot[0]) < tag.w / 2 + size * 0.5 && Math.abs(py - spot[1]) < tag.h / 2 + size * 0.5) && boxes.every((u) => boxDist(u, px, py) > size * 0.45);
      });
      if (free) {
        at = [x, y];
        break;
      }
    }
    if (!at) return null;
    let ang = (Math.atan2(-ey, ex) * 180) / Math.PI;
    if (ang > 90) ang -= 180;
    if (ang < -90) ang += 180;
    return (
      <text key={i} x={at[0]} y={-at[1]} fontSize={size} fontWeight={600} fill="#2A3526" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${ang} ${at[0]} ${-at[1]})`} className="num">
        {len.toFixed(2)} m
      </text>
    );
  });
}

const NameTag = memo(function NameTag({ plot, count, active, x, y, tag }: { plot: Plot; count: number; active: boolean; x: number; y: number; tag: Tag }) {
  const at = `translate(${x} ${-y})`;
  if (tag.numberOnly)
    return (
      <g transform={at}>
        <circle r={tag.w / 2} fill={active ? '#2A3526' : '#FFFDF6'} />
        <text y={tag.main * 0.36} textAnchor="middle" fontSize={tag.main} fontWeight={700} fill={active ? '#F2DDB0' : '#2A3526'}>
          {plot.number}
        </text>
      </g>
    );
  return (
    <g transform={at}>
      <rect x={-tag.w / 2} y={-tag.h / 2} width={tag.w} height={tag.h} rx={tag.h * 0.26} fill={active ? '#2A3526' : '#FFFDF6'} fillOpacity={active ? 0.95 : 0.86} />
      <text y={-tag.h / 2 + 1 + tag.main * 0.88} textAnchor="middle" fontSize={tag.main} fontWeight={700} fill={active ? '#F2DDB0' : '#2A3526'}>
        Plot {plot.number}
      </text>
      <text y={tag.h / 2 - 0.85 - tag.sub * 0.2} textAnchor="middle" fontSize={tag.sub} fontWeight={500} fill={active ? '#FFFDF6' : '#4F6B47'} className="num">
        {count ? `${count} unit${count > 1 ? 's' : ''}` : `${plot.cents} cents`}
      </text>
    </g>
  );
});

/* ───────────── life on the land ───────────── */
const Tractor = memo(function Tractor({ frame: f }: { frame: Frame }) {
  return (
    <svg className="map-drive absolute" width={3.8 * f.s} height={2 * f.s} viewBox="-2.2 -1 3.8 2" style={{ left: f.x + 2.2 * f.s, top: f.y - 21.3 * f.s, '--run': `${92 * f.s}px` } as CSSProperties} aria-hidden>
      <rect x={-2.1} y={-0.95} width={1.5} height={1.9} rx={0.3} fill="#2A2A28" />
      <rect x={-1.6} y={-0.65} width={3.1} height={1.3} rx={0.4} fill="#C24A33" />
      <rect x={-1.3} y={-0.5} width={1.3} height={1} rx={0.2} fill="#F7E3B0" />
    </svg>
  );
});

const Sky = memo(function Sky({ frame: f }: { frame: Frame }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {[0, 1].map((i) => (
        <div
          key={i}
          className="map-cloud absolute left-0"
          style={{ top: f.y + (i ? -19 : -79) * f.s, width: (68 - i * 20) * f.s, height: (22 - i * 4) * f.s, background: 'radial-gradient(closest-side, rgba(32,57,27,0.13) 20%, rgba(32,57,27,0))', animationDuration: `${70 + i * 34}s`, animationDelay: `${-i * 40}s` }}
        />
      ))}
      <div className="map-birds absolute left-0" style={{ top: f.y - 82 * f.s }}>
        {[0, 1, 2].map((i) => (
          <svg key={i} className="map-flap absolute" width={3.8 * f.s} height={1.4 * f.s} viewBox="-1.9 -1 3.8 1.4" style={{ left: i * 4 * f.s, top: Math.abs(i - 1) * 2.4 * f.s, animationDelay: `${-i * 0.23}s` }}>
            <path d="M-1.8 0q0.9-1.3 1.8 0q0.9-1.3 1.8 0" fill="none" stroke="#2A3526" strokeWidth={0.35} strokeLinecap="round" />
          </svg>
        ))}
      </div>
    </div>
  );
});

/** The seven plots on the estate, with every planned unit drawn to scale in its place. */
export function MasterPlan() {
  const plotId = useEstateStore((s) => s.plotId);
  const placements = useEstatePlacements();
  const projects = useProjectMap();

  const box = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<Frame>({ s: 3, x: 0, y: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const [w, h] = [el.clientWidth, el.clientHeight];
      if (!w || !h) return;
      const s = Math.min(w / HOME[2], h / HOME[3]);
      const next = { s, x: (w - HOME[2] * s) / 2 - HOME[0] * s, y: (h - HOME[3] * s) / 2 - HOME[1] * s };
      setFrame((f) => (Math.abs(f.s - next.s) + Math.abs(f.x - next.x) + Math.abs(f.y - next.y) < 0.01 ? f : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const settled = useRef(false);
  useEffect(() => {
    settled.current = true;
  }, []);

  const scale = Math.max(0.5, Math.round(frame.s * 20) / 20);
  const tag = useMemo(() => tagSize(scale), [scale]);
  const outlines = useMemo(() => placements.map((p) => p.plot.polygon as V[]), []); // eslint-disable-line react-hooks/exhaustive-deps
  const items = useMemo(
    () =>
      placements.map(({ plot, layout }) => {
        const poly = plot.polygon as V[];
        const boxes = layout.placed.map((u) => boxOf(layout, u));
        return { plot, layout, poly, boxes, spot: labelSpot(layout, poly, boxes, tag.w / 2, tag.h / 2) };
      }),
    [placements, tag],
  );
  const chosen = items.find((i) => i.plot.id === plotId);

  if (!items.length) return <div className="grid h-full place-items-center text-sm text-forest-900/70">The synced plots have no master-plan drawing.</div>;

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden bg-[#93B565]" data-testid="master-plan">
      <Land plots={outlines} />
      <svg {...SHEET} role="img" aria-label="Agri Estate layout with seven plots" style={{ willChange: 'transform' }}>
        {items.map(({ plot, layout }) => (
          <PlotLand key={plot.id} plot={plot} layout={layout} active={plot.id === plotId} />
        ))}
      </svg>

      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {items.map(({ plot, layout }) =>
          layout.placed.map((u) => {
            const p = projects.get(u.projectId);
            return p && <PlacedTop key={`${plot.id}/${u.key}`} layout={layout} unit={u} project={p} frame={frame} settled={settled} />;
          }),
        )}
        <Tractor frame={frame} />
      </div>

      <svg {...SHEET} className={`${SHEET.className} pointer-events-none`} style={{ willChange: 'transform' }} aria-hidden>
        {chosen && <polygon points={pts(chosen.poly)} fill="none" stroke="#B7802F" strokeWidth={1.1} strokeLinejoin="round" />}
        {chosen && scale >= 3.6 && <Sides poly={chosen.poly} boxes={chosen.boxes} spot={chosen.spot} tag={tag} scale={scale} />}
        <circle cx={ESTATE_BOREWELL[0]} cy={-ESTATE_BOREWELL[1]} r={1.3} fill="#1F6F8B" stroke="#fff" strokeWidth={0.4} />
        <text x={ESTATE_ENTRY.at[0] + 3.4} y={-ESTATE_ENTRY.at[1] + 1.2} fontSize={Math.max(2.7, 11.5 / scale)} fill="#2A3526" fontWeight={700} stroke="#A9C779" strokeWidth={0.7} style={{ paintOrder: 'stroke' }}>
          {tag.numberOnly ? 'Entrance' : 'Estate entrance'}
        </text>
        {items.map(({ plot, layout, spot }) => (
          <NameTag key={plot.id} plot={plot} count={layout.placed.length} active={plot.id === plotId} x={spot[0]} y={spot[1]} tag={tag} />
        ))}
      </svg>
      <Sky frame={frame} />
    </div>
  );
}
