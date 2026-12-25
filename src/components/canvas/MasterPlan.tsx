import { useReducedMotion } from 'framer-motion';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ESTATE_BOREWELL, ESTATE_BOUNDS, ESTATE_ENTRY, ESTATE_ROADS, M_TO_FT } from '../../data/estatePlan';
import { pointInPoly } from '../../engine/packing';
import { useProjectMap } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { LayoutResult, ModelKey, Plot } from '../../types';
import { useEstatePlacements } from './estateGeometry';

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

/** Does a tag of half-size hw × hh centred on (x, y) touch the unit? */
const touches = (x: number, y: number, hw: number, hh: number, u: V[]) =>
  [-1, -0.5, 0, 0.5, 1].some((a) => [-1, 0, 1].some((b) => pointInPoly(x + a * hw, y + b * hh, u))) || u.some(([a, b]) => Math.abs(a - x) < hw && Math.abs(b - y) < hh);

/** A clear spot inside the plot for its name tag. It moves only when a unit needs the place. */
function labelSpot(poly: V[], units: V[][], hw: number, hh: number): V {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const find = (us: V[][]) => {
    let best: V = [(x0 + x1) / 2, (y0 + y1) / 2];
    let score = -Infinity;
    for (let i = 1; i < 24; i++)
      for (let j = 1; j < 24; j++) {
        const x = x0 + ((x1 - x0) * i) / 24;
        const y = y0 + ((y1 - y0) * j) / 24;
        if (!pointInPoly(x, y, poly)) continue;
        const off = [-1, 0, 1].flatMap((a) => [-1, 1].map((b) => pointInPoly(x + a * hw, y + b * hh, poly))).filter((ok) => !ok).length;
        const hit = us.filter((u) => touches(x, y, hw, hh, u)).length;
        const s = -off * 6 - hit * 20 + Math.min(polyDist(x, y, poly), ...us.map((u) => (pointInPoly(x, y, u) ? -polyDist(x, y, u) : polyDist(x, y, u)))) - Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2) * 0.02;
        if (s > score) {
          score = s;
          best = [x, y];
        }
      }
    return best;
  };
  const home = find([]);
  return units.some((u) => touches(home[0], home[1], hw, hh, u)) ? find(units) : home;
}

/** Top view of one unit, drawn in feet inside a w × d box. */
function UnitTop({ model, w, d, accent, still }: { model: ModelKey; w: number; d: number; accent: string; still: boolean }) {
  if (d > w) {
    return (
      <g transform={`translate(${w} 0) rotate(90)`}>
        <UnitTop model={model} w={d} d={w} accent={accent} still={still} />
      </g>
    );
  }
  if (model === 'goat') {
    const shed = d * 0.55;
    return (
      <g>
        <rect width={w} height={d} rx={1} fill="#C9B384" />
        <rect width={w} height={shed / 2} fill="#A8493A" />
        <rect y={shed / 2} width={w} height={shed / 2} fill="#C4604D" />
        <path d={`M0 ${shed / 2}H${w}`} stroke="#7F3329" strokeWidth={0.9} />
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d={`M${(w / 10) * (i + 0.5)} 0V${shed}`} stroke="#7F3329" strokeOpacity={0.25} strokeWidth={0.4} />
        ))}
        <rect x={0.6} y={shed} width={w - 1.2} height={d - shed - 0.6} fill="none" stroke="#6E5338" strokeWidth={0.7} strokeDasharray="2.4 1.2" />
        {Array.from({ length: 9 }, (_, i) => {
          const x = 4 + ((i * 6.1) % (w - 8));
          const y = shed + 4 + ((i * 4.7) % (d - shed - 8));
          return (
            <g key={i} className={still ? undefined : 'map-graze'} style={{ animationDelay: `${-i * 1.7}s`, animationDuration: `${7 + (i % 3) * 2}s` }}>
              <ellipse cx={x} cy={y} rx={1.7} ry={0.95} fill={['#FFFDF6', '#6B4630', '#F2E8D6'][i % 3]} />
              <circle cx={x + 1.9} cy={y - 0.2} r={0.7} fill={['#FFFDF6', '#6B4630', '#4A3326'][i % 3]} />
            </g>
          );
        })}
      </g>
    );
  }
  if (model === 'crab') {
    return (
      <g>
        <rect width={w} height={d} rx={0.8} fill="#DDF1EE" stroke="#4A8790" strokeWidth={0.7} />
        {Array.from({ length: 3 }, (_, r) => (
          <g key={r}>
            {Array.from({ length: 8 }, (_, c) => (
              <rect key={c} x={1.2 + (c * (w - 2.4)) / 8} y={1.1 + r * 2.9} width={(w - 2.4) / 8 - 0.4} height={2} rx={0.3} fill={(r + c) % 3 ? '#4FA3AE' : accent} />
            ))}
          </g>
        ))}
        <path d={`M0 ${d}L${w * 0.45} 0h${w * 0.18}L${w * 0.18} ${d}z`} fill="#fff" opacity={0.28} />
      </g>
    );
  }
  const r = Math.min(w / 4, d / 2) * 0.82;
  return (
    <g>
      <rect width={w} height={d} rx={1} fill="#D8D3C5" />
      {[w * 0.26, w * 0.74].map((cx, k) => (
        <g key={cx}>
          <circle cx={cx} cy={d / 2} r={r} fill="#1F6F8B" />
          <circle cx={cx} cy={d / 2} r={r * 0.88} fill="#56B4C4" />
          <circle cx={cx} cy={d / 2} r={r * 0.24} fill="none" stroke="#EAF7F6" strokeWidth={0.6} opacity={0.8} />
          <g>
            {!still && <animateTransform attributeName="transform" type="rotate" from={`${k ? 360 : 0} ${cx} ${d / 2}`} to={`${k ? 0 : 360} ${cx} ${d / 2}`} dur="16s" repeatCount="indefinite" />}
            {[0, 1, 2, 3, 4].map((i) => {
              const a = (i / 5) * Math.PI * 2;
              return <ellipse key={i} cx={cx + Math.cos(a) * r * 0.62} cy={d / 2 + Math.sin(a) * r * 0.62} rx={1.5} ry={0.5} fill="#EAF2F4" transform={`rotate(${(a * 180) / Math.PI + 90} ${cx + Math.cos(a) * r * 0.62} ${d / 2 + Math.sin(a) * r * 0.62})`} />;
            })}
          </g>
        </g>
      ))}
    </g>
  );
}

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

/** The seven plots on the estate, with every planned unit drawn to scale in its place. */
export function MasterPlan() {
  const plots = useEstateStore((s) => s.plots);
  const plotId = useEstateStore((s) => s.plotId);
  const setPlot = useEstateStore((s) => s.setPlot);
  const setView = useEstateStore((s) => s.setView);
  const highlight = useEstateStore((s) => s.highlightProjectId);
  const placements = useEstatePlacements();
  const projects = useProjectMap();
  const still = Boolean(useReducedMotion());
  const [hover, setHover] = useState<string | null>(null);

  // Tags are sized from the drawing's real scale (pixels per metre), so they read at any window size.
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(3);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setScale(Math.max(0.5, Math.round(Math.min(el.clientWidth / HOME[2], el.clientHeight / HOME[3]) * 20) / 20));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const tag = useMemo(() => {
    if (scale < 2.1) {
      const r = 11.5 / scale;
      return { numberOnly: true, main: 14 / scale, sub: 0, w: r * 2, h: r * 2 };
    }
    const main = Math.max(3.1, 13 / scale);
    const sub = Math.max(2.2, 11.5 / scale);
    const w = Math.max(main * 3.2, sub * 4.1) + 2.6;
    const k = Math.min(1, 21 / w); // the narrowest plot is 22 m wide
    return { numberOnly: false, main: main * k, sub: sub * k, w: w * k, h: (main * 1.15 + sub * 1.15 + 2) * k };
  }, [scale]);

  const mapped = plots.filter((p): p is Plot & { polygon: V[] } => Boolean(p.polygon));
  const trees = useMemo(() => TREES(mapped.map((p) => p.polygon)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo(
    () =>
      placements.map(({ plot, layout }) => {
        const units = layout.placed.map((u) => ({
          u,
          poly: [toEstate(layout, u.x, u.y), toEstate(layout, u.x + u.w, u.y), toEstate(layout, u.x + u.w, u.y + u.d), toEstate(layout, u.x, u.y + u.d)] as V[],
        }));
        const poly = plot.polygon as V[];
        return { plot, layout, units, poly, spot: labelSpot(poly, units.map((x) => x.poly), tag.w / 2, tag.h / 2) };
      }),
    [placements, tag],
  );

  if (!mapped.length) return <div className="grid h-full place-items-center text-sm text-forest-900/70">The synced plots have no master-plan drawing.</div>;

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden bg-[#93B565]" data-testid="master-plan">
      <svg viewBox={HOME.join(' ')} className="h-full w-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Agri Estate layout with seven plots" style={{ overflow: 'visible' }}>
        <defs>
          <linearGradient id="mp-land" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#A9C779" />
            <stop offset="1" stopColor="#7FA553" />
          </linearGradient>
          <radialGradient id="mp-cloud">
            <stop offset="0.2" stopColor="#20391B" stopOpacity="0.13" />
            <stop offset="1" stopColor="#20391B" stopOpacity="0" />
          </radialGradient>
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

        {trees.map((t, i) => (
          <g key={i}>
            <ellipse cx={t.x + t.r * 0.45} cy={-t.y + t.r * 0.5} rx={t.r} ry={t.r * 0.85} fill="#2F5427" opacity={0.28} />
            <circle cx={t.x} cy={-t.y} r={t.r} fill={t.c} />
            <circle cx={t.x - t.r * 0.28} cy={-t.y - t.r * 0.3} r={t.r * 0.5} fill="#A9CC78" opacity={0.4} />
          </g>
        ))}

        {items.map(({ plot, layout, units, poly, spot }) => {
          const active = plot.id === plotId;
          return (
            <g
              key={plot.id}
              className="cursor-pointer"
              onMouseEnter={() => setHover(plot.id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => setPlot(plot.id)}
              onDoubleClick={() => {
                setPlot(plot.id);
                setView('3d');
              }}
              data-testid={`mp-${plot.id}`}
            >
              <polygon points={pts(poly)} transform="translate(0.6 0.8)" fill="#2F5427" opacity={0.25} />
              <polygon points={pts(poly)} fill={active ? '#CFE39B' : hover === plot.id ? '#C0D88C' : '#B3CE80'} stroke="#FBF7EA" strokeWidth={0.7} strokeLinejoin="round" />
              <polygon points={pts(layout.site.infraPolygon.map(([x, y]) => toEstate(layout, x, y)))} fill="#D9CDB0" opacity={0.75} />
              {units.map(({ u, poly: up }) => {
                const p = projects.get(u.projectId);
                if (!p) return null;
                const f = layout.site.frame!;
                const [ex, ey] = toEstate(layout, u.x, u.y);
                const k = 1 / M_TO_FT;
                const fresh = active && u.projectId === highlight;
                return (
                  <g key={u.key} className={still ? undefined : 'map-pop'} style={{ transformOrigin: `${(up[0][0] + up[2][0]) / 2}px ${-(up[0][1] + up[2][1]) / 2}px` }}>
                    <polygon points={pts(up)} transform="translate(0.45 0.6)" fill="#2A3526" opacity={0.3} />
                    <g transform={`matrix(${f.ux[0] * k} ${-f.ux[1] * k} ${f.uy[0] * k} ${-f.uy[1] * k} ${ex} ${-ey})`}>
                      <UnitTop model={p.model} w={u.w} d={u.d} accent={p.accent} still={still} />
                    </g>
                    {fresh && <polygon points={pts(up)} fill="none" stroke="#FFF6D8" strokeWidth={0.6} strokeLinejoin="round" className={still ? undefined : 'map-glow'} />}
                  </g>
                );
              })}
              {active && <polygon points={pts(poly)} fill="none" stroke="#B7802F" strokeWidth={1.1} strokeLinejoin="round" />}
              {/* surveyed side lengths of the selected plot, once there is room to read them */}
              {active &&
                scale >= 3.6 &&
                poly.map((a, i) => {
                  const b = poly[(i + 1) % poly.length];
                  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
                  const size = Math.max(1.9, 10.5 / scale);
                  if (len < size * 4.4) return null;
                  const mx = (a[0] + b[0]) / 2;
                  const my = (a[1] + b[1]) / 2;
                  let [nx, ny] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
                  if (!pointInPoly(mx + nx * 0.5, my + ny * 0.5, poly)) [nx, ny] = [-nx, -ny];
                  const [tx, ty] = [mx + nx * size * 0.95, my + ny * size * 0.95];
                  if (units.some((u) => pointInPoly(tx, ty, u.poly))) return null;
                  if (Math.abs(tx - spot[0]) < tag.w / 2 + size * 1.2 && Math.abs(ty - spot[1]) < tag.h / 2 + size * 0.8) return null; // under the name tag
                  let ang = (Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180) / Math.PI;
                  if (ang > 90) ang -= 180;
                  if (ang < -90) ang += 180;
                  return (
                    <text key={i} x={tx} y={-ty} fontSize={size} fontWeight={600} fill="#2A3526" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${ang} ${tx} ${-ty})`} className="num">
                      {len.toFixed(2)} m
                    </text>
                  );
                })}
            </g>
          );
        })}

        {/* tractor on the estate road */}
        <g>
          <g transform={still ? 'translate(40 -20.3)' : undefined}>
            {!still && <animateMotion dur="46s" repeatCount="indefinite" path="M4-20.3H96H4" keyPoints="0;0.5;1" keyTimes="0;0.5;1" calcMode="linear" />}
            <rect x={-2.1} y={-0.95} width={1.5} height={1.9} rx={0.3} fill="#2A2A28" />
            <rect x={-1.6} y={-0.65} width={3.1} height={1.3} rx={0.4} fill="#C24A33" />
            <rect x={-1.3} y={-0.5} width={1.3} height={1} rx={0.2} fill="#F7E3B0" />
          </g>
        </g>

        <g pointerEvents="none">
          <circle cx={ESTATE_BOREWELL[0]} cy={-ESTATE_BOREWELL[1]} r={1.3} fill="#1F6F8B" stroke="#fff" strokeWidth={0.4} />
          <text x={ESTATE_ENTRY.at[0] + 3.4} y={-ESTATE_ENTRY.at[1] + 1.2} fontSize={Math.max(2.7, 11.5 / scale)} fill="#2A3526" fontWeight={700} stroke="#A9C779" strokeWidth={0.7} style={{ paintOrder: 'stroke' }}>
            {tag.numberOnly ? 'Entrance' : 'Estate entrance'}
          </text>
          {items.map(({ plot, units, spot }) => {
            const active = plot.id === plotId;
            const sub = units.length ? `${units.length} unit${units.length > 1 ? 's' : ''}` : `${plot.cents} cents`;
            if (tag.numberOnly)
              return (
                <g key={plot.id} transform={`translate(${spot[0]} ${-spot[1]})`}>
                  <circle r={tag.w / 2} fill={active ? '#2A3526' : '#FFFDF6'} />
                  <text y={tag.main * 0.36} textAnchor="middle" fontSize={tag.main} fontWeight={700} fill={active ? '#F2DDB0' : '#2A3526'}>
                    {plot.number}
                  </text>
                </g>
              );
            return (
              <g key={plot.id} transform={`translate(${spot[0]} ${-spot[1]})`}>
                <rect x={-tag.w / 2} y={-tag.h / 2} width={tag.w} height={tag.h} rx={tag.h * 0.26} fill={active ? '#2A3526' : '#FFFDF6'} fillOpacity={active ? 0.95 : 0.86} />
                <text y={-tag.h / 2 + 1 + tag.main * 0.88} textAnchor="middle" fontSize={tag.main} fontWeight={700} fill={active ? '#F2DDB0' : '#2A3526'}>
                  Plot {plot.number}
                </text>
                <text y={tag.h / 2 - 0.85 - tag.sub * 0.2} textAnchor="middle" fontSize={tag.sub} fontWeight={500} fill={active ? '#FFFDF6' : '#4F6B47'} className="num">
                  {sub}
                </text>
              </g>
            );
          })}
        </g>

        {!still && (
          <g pointerEvents="none">
            {[0, 1].map((i) => (
              <ellipse key={i} rx={34 - i * 10} ry={11 - i * 2} cy={i ? -10 : -68} fill="url(#mp-cloud)">
                <animate attributeName="cx" from="-140" to="230" dur={`${70 + i * 34}s`} begin={`${-i * 40}s`} repeatCount="indefinite" />
              </ellipse>
            ))}
            {[0, 1, 2].map((i) => (
              <path key={`b${i}`} d="M-1.8 0q0.9-1.3 1.8 0q0.9-1.3 1.8 0" fill="none" stroke="#2A3526" strokeWidth={0.35} strokeLinecap="round" transform={`translate(${i * 4} ${Math.abs(i - 1) * 2.4})`}>
                <animateMotion dur="38s" begin="-9s" repeatCount="indefinite" path="M-80-40Q40-95 190-70" />
              </path>
            ))}
          </g>
        )}
      </svg>
    </div>
  );
}
