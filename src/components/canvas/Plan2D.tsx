import { motion } from 'framer-motion';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { projectMetrics } from '../../engine/finance';
import { pointInPoly } from '../../engine/packing';
import { useLayout, useProjectMap } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { PlacedUnit, Rect } from '../../types';
import { FT_TO_M, formatNum } from '../../utils/format';
import { SpecsCard } from './SpecsCard';

const STOPS = ['#F4EBC6', '#E0C35A', '#8DB453', '#2E7D4F', '#0A3D2F'];

function lerpColor(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => [(s >> 16) & 255, (s >> 8) & 255, s & 255];
  const [r1, g1, b1] = ch(pa);
  const [r2, g2, b2] = ch(pb);
  const m = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `rgb(${m(r1, r2)},${m(g1, g2)},${m(b1, b2)})`;
}
export function heatColor(t: number) {
  const x = Math.max(0, Math.min(1, t)) * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(x));
  return lerpColor(STOPS[i], STOPS[i + 1], x - i);
}
export const HEAT_GRADIENT = `linear-gradient(90deg, ${STOPS.join(',')})`;

export function Plan2D({ mode }: { mode: 'blueprint' | 'heat' }) {
  const layout = useLayout();
  const map = useProjectMap();
  const projects = useEstateStore((s) => s.projects);
  const scenario = useEstateStore((s) => s.scenario);
  const share = useEstateStore((s) => s.share);
  const selectedKey = useEstateStore((s) => s.selectedKey);
  const highlight = useEstateStore((s) => s.highlightProjectId);
  const selectUnit = useEstateStore((s) => s.selectUnit);
  const selections = useEstateStore((s) => s.selections);
  const { site, placed } = layout;
  const W = site.widthFt;
  const D = site.depthFt;
  const pad = Math.max(W, D) * 0.09;
  const fs = Math.max(W, D) / 58;
  const flip = (r: Rect) => ({ x: r.x, y: D - r.y - r.d, w: r.w, h: r.d });

  // ₹ per sq.ft. per year (investor share, scenario-adjusted)
  const density = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of projects) m.set(p.id, projectMetrics(p, scenario, share).avgInvestor / (p.widthFt * p.depthFt));
    return m;
  }, [projects, scenario, share]);
  const maxDensity = useMemo(() => Math.max(1, ...density.values()), [density]);
  const scale = (v: number) => Math.sqrt(v / maxDensity);

  const cells = useMemo(() => {
    if (mode !== 'heat') return [];
    const c = Math.max(W, D) / 64;
    const out: { x: number; y: number; s: number; fill: string }[] = [];
    for (let x = 0; x < W - 1e-6; x += c) {
      for (let y = 0; y < D - 1e-6; y += c) {
        const cx = x + c / 2;
        const cy = y + c / 2;
        if (!pointInPoly(cx, cy, site.polygon)) continue;
        const u = placed.find((p) => cx >= p.x && cx <= p.x + p.w && cy >= p.y && cy <= p.y + p.d);
        let fill: string;
        if (u) fill = heatColor(scale(density.get(u.projectId) ?? 0));
        else if (pointInPoly(cx, cy, site.infraPolygon)) fill = '#9AA3A8';
        else fill = 'rgba(255,255,255,0.06)';
        out.push({ x, y: D - y - c, s: c, fill });
      }
    }
    return out;
  }, [mode, W, D, placed, density, site.polygon, site.infraPolygon, maxDensity]);

  // Floating tooltip anchored to the selected unit
  const wrap = useRef<HTMLDivElement>(null);
  const selRef = useRef<SVGRectElement>(null);
  const [tip, setTip] = useState<{ left: number; top: number } | null>(null);
  const selected = placed.find((p) => p.key === selectedKey) ?? null;

  useLayoutEffect(() => {
    const place = () => {
      if (!selRef.current || !wrap.current) return setTip(null);
      const r = selRef.current.getBoundingClientRect();
      const c = wrap.current.getBoundingClientRect();
      const left = Math.min(c.width - 268, Math.max(8, r.right - c.left + 10));
      const top = Math.min(c.height - 230, Math.max(60, r.top - c.top));
      setTip({ left, top });
    };
    place();
    const ro = new ResizeObserver(place);
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [selectedKey, placed]);

  const blue = mode === 'blueprint';
  const bg = blue ? 'bg-[#0B2A3F]' : 'bg-forest-950';
  const line = blue ? 'rgba(173,216,255,0.9)' : 'rgba(247,245,239,0.85)';
  const util = flip(site.utility);
  const poly = (p: [number, number][]) => p.map(([x, y]) => `${x},${D - y}`).join(' ');
  const infraLabelY = D - (site.infra.d * 0.5);
  const infraLabelX = (() => {
    const xs = site.infraPolygon.map((v) => v[0]);
    return (Math.min(...xs) + Math.min(util.x, Math.max(...xs))) / 2;
  })();
  const northDeg = (Math.atan2(site.north[0], site.north[1]) * 180) / Math.PI;

  function renderUnit(u: PlacedUnit) {
    const p = map.get(u.projectId);
    const r = flip(u);
    const isSel = u.key === selectedKey;
    const isHi = u.projectId === highlight;
    const fill = blue ? (p?.accent ?? '#888') : 'transparent';
    const showLabel = r.w > fs * 6 && r.h > fs * 2.2;
    return (
      <motion.g
        key={u.key}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: `${r.x + r.w / 2}px ${r.y + r.h / 2}px`, transformBox: 'view-box' as CSSProperties['transformBox'] }}
        onClick={(e) => {
          e.stopPropagation();
          selectUnit(u.key);
        }}
        className="cursor-pointer"
        data-testid={`plan-unit-${u.key}`}
      >
        <rect
          ref={isSel ? selRef : undefined}
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          rx={fs * 0.3}
          fill={fill}
          fillOpacity={blue ? 0.32 : 0}
          stroke={isSel ? '#D4AF37' : isHi ? '#EBD58A' : line}
          strokeWidth={isSel ? fs * 0.32 : isHi ? fs * 0.22 : fs * 0.1}
        />
        {blue && (
          <>
            <line x1={r.x} y1={r.y} x2={r.x + r.w} y2={r.y + r.h} stroke={line} strokeOpacity={0.18} strokeWidth={fs * 0.05} />
            <line x1={r.x + r.w} y1={r.y} x2={r.x} y2={r.y + r.h} stroke={line} strokeOpacity={0.18} strokeWidth={fs * 0.05} />
          </>
        )}
        {showLabel && (
          <text x={r.x + r.w / 2} y={r.y + r.h / 2} textAnchor="middle" fill="#fff" fontSize={fs * 0.95} fontWeight={600} style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.35)', strokeWidth: fs * 0.15 }}>
            <tspan x={r.x + r.w / 2} dy={-fs * 0.2}>
              {(p?.name ?? '').replace(/\s*\(.*\)/, '')}
              {(selections[u.projectId] ?? 0) > 1 && ` #${u.index + 1}`}
            </tspan>
            <tspan x={r.x + r.w / 2} dy={fs * 1.15} fontSize={fs * 0.75} fontWeight={400} opacity={0.85}>
              {blue ? `${formatNum(u.w)} × ${formatNum(u.d)} ft` : `₹${formatNum(density.get(u.projectId) ?? 0)}/sq.ft./yr`}
            </tspan>
          </text>
        )}
      </motion.g>
    );
  }

  return (
    <div ref={wrap} className={`relative h-full w-full ${bg}`} data-testid={`plan-${mode}`}>
      <svg viewBox={`${-pad} ${-pad} ${W + pad * 2} ${D + pad * 2}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet" onClick={() => selectUnit(null)}>
        <defs>
          <pattern id={`minor-${mode}`} width={10} height={10} patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke={blue ? 'rgba(140,190,240,0.13)' : 'rgba(255,255,255,0.04)'} strokeWidth={0.3} />
          </pattern>
          <pattern id={`major-${mode}`} width={50} height={50} patternUnits="userSpaceOnUse">
            <rect width={50} height={50} fill={`url(#minor-${mode})`} />
            <path d="M 50 0 L 0 0 0 50" fill="none" stroke={blue ? 'rgba(140,190,240,0.28)' : 'rgba(255,255,255,0.08)'} strokeWidth={0.6} />
          </pattern>
          <pattern id="hatch" width={fs * 0.8} height={fs * 0.8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={fs * 0.8} stroke={blue ? 'rgba(173,216,255,0.35)' : 'rgba(255,255,255,0.25)'} strokeWidth={fs * 0.12} />
          </pattern>
        </defs>
        <rect x={-pad} y={-pad} width={W + pad * 2} height={D + pad * 2} fill={`url(#major-${mode})`} />

        {mode === 'heat' && cells.map((c, i) => <rect key={i} x={c.x} y={c.y} width={c.s + 0.2} height={c.s + 0.2} fill={c.fill} />)}

        {/* exact plot boundary from the layout drawing */}
        <polygon points={poly(site.polygon)} fill={blue ? 'rgba(173,216,255,0.04)' : 'none'} stroke={line} strokeWidth={fs * 0.22} strokeLinejoin="round" />

        {/* farm road & utility strip along the frontage (12%) */}
        <polygon points={poly(site.infraPolygon)} fill="url(#hatch)" stroke={line} strokeOpacity={0.5} strokeWidth={fs * 0.06} />
        <rect x={util.x} y={util.y} width={util.w} height={util.h} fill={blue ? 'rgba(212,175,55,0.18)' : 'rgba(212,175,55,0.3)'} stroke="#D4AF37" strokeOpacity={0.7} strokeWidth={fs * 0.08} />
        <text x={infraLabelX} y={infraLabelY + fs * 0.3} textAnchor="middle" fill={line} fontSize={Math.min(fs * 0.8, site.infra.d * 0.45)} opacity={0.85}>
          FARM ROAD · 12%
        </text>
        <text x={util.x + util.w / 2} y={util.y + util.h / 2 + fs * 0.25} textAnchor="middle" fill="#EBD58A" fontSize={Math.min(fs * 0.62, util.h * 0.5, util.w / 9)}>
          BOREWELL · TANK · SOLAR
        </text>
        {/* gate on the road frontage */}
        <g transform={`translate(${site.gate[0]}, ${D - site.gate[1]})`}>
          <rect x={-fs * 1.6} y={-fs * 0.25} width={fs * 3.2} height={fs * 0.5} fill="#D4AF37" />
          <text y={fs * 1.5} textAnchor="middle" fill="#D4AF37" fontSize={fs * 0.75} fontWeight={700} letterSpacing={fs * 0.12}>
            GATE · ESTATE ROAD
          </text>
        </g>

        {/* surveyed edge lengths */}
        <g fill={line} fontSize={fs * 0.72}>
          {site.edges.map((e, i) => {
            if (e.lengthFt < 12) return null;
            const ax = e.a[0];
            const ay = D - e.a[1];
            const bx = e.b[0];
            const by = D - e.b[1];
            const mx = (ax + bx) / 2;
            const my = (ay + by) / 2;
            // outward normal (polygon may be either winding: pick the side away from the centroid)
            let nx = -(by - ay);
            let ny = bx - ax;
            const l = Math.hypot(nx, ny) || 1;
            nx /= l;
            ny /= l;
            if ((mx + nx - W / 2) ** 2 + (my + ny - D / 2) ** 2 < (mx - W / 2) ** 2 + (my - D / 2) ** 2) {
              nx = -nx;
              ny = -ny;
            }
            const off = fs * (e.front ? 2.6 : 1.1);
            const tx = mx + nx * off;
            const ty = my + ny * off;
            let ang = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
            if (ang > 90) ang -= 180;
            if (ang < -90) ang += 180;
            return (
              <text key={i} x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${ang} ${tx} ${ty})`} className="num" opacity={0.9}>
                {formatNum(e.lengthFt)} ft · {(e.lengthFt * FT_TO_M).toFixed(2)} m
              </text>
            );
          })}
        </g>

        {placed.map((u) => renderUnit(u))}

        {/* north arrow, rotated to the real orientation of this plot */}
        <g transform={`translate(${W + pad * 0.45}, ${-pad * 0.1}) rotate(${northDeg})`} fill={line} fontSize={fs * 0.9} fontWeight={700}>
          <path d={`M0 ${-fs * 1.4} L${fs * 0.55} ${fs * 0.6} L0 ${fs * 0.2} L${-fs * 0.55} ${fs * 0.6} Z`} />
          <text y={-fs * 1.8} textAnchor="middle">
            N
          </text>
        </g>
      </svg>

      {selected && tip && (
        <div className="absolute z-20" style={{ left: tip.left, top: tip.top }}>
          <SpecsCard unit={selected} />
        </div>
      )}
    </div>
  );
}
