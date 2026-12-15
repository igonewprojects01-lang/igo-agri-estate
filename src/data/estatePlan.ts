import type { Plot, PlotFrame } from '../types';

/**
 * IGO Agri Estate — 7-plot master plan.
 *
 * Commercials from the Agri Estate quotation:
 *   186 cents = 81,021.60 sq.ft. · 1 cent = 435.60 sq.ft.
 *   ₹210 / sq.ft. + 18% GST = ₹247.80 / sq.ft.
 *
 * Geometry: every plot is the exact polygon from "Agriestate layout", rebuilt from
 * the dimension labels on the drawing. The labels say "ft" but only add up to the
 * quoted cents as metres (plot 3: 22.18 × 41.55 m = 921.6 m² ≈ 22.8 cents), so they
 * are read as metres. Coordinates are metres, x = east, y = north, origin at the
 * south-west corner of plot 6.
 *
 * Each plot also has a planning frame: an origin on its road frontage, `ux` along the
 * frontage (to the right of someone standing on the road and facing the plot) and
 * `uy` pointing into the plot. Layouts are packed inside the real polygon in that frame.
 */

export const SQFT_PER_CENT = 435.6;
export const SQM_TO_SQFT = 10.7639;
export const M_TO_FT = 3.28084;
export const RATE_PER_SQFT = 210;
export const GST_PCT = 18;
export const RATE_WITH_GST = RATE_PER_SQFT * (1 + GST_PCT / 100); // 247.80
export const LAND_APPRECIATION_PCT = 10;

type V = [number, number];

interface PlotSpec {
  number: number;
  cents: number;
  color: string;
  polygon: V[];
  /** Frontage segment on the road: [from, to] with the plot on the left of from→to */
  front: [V, V];
}

const SPECS: PlotSpec[] = [
  {
    number: 1,
    cents: 31,
    color: '#8A9A5B',
    polygon: [[86.13, 21.85], [99.65, 21.85], [99.65, 15.2], [143.9, 27.2], [146.1, 43.1], [100.16, 45.16], [86.13, 42.36]],
    front: [[99.65, 15.2], [143.9, 27.2]],
  },
  {
    number: 2,
    cents: 31,
    color: '#7BA070',
    polygon: [[47.94, 21.85], [86.13, 21.85], [86.13, 42.36], [70.64, 45.4], [70.64, 63.4], [47.94, 63.4]],
    front: [[47.94, 21.85], [86.13, 21.85]],
  },
  { number: 3, cents: 22, color: '#A3B08A', polygon: [[25.76, 21.85], [47.94, 21.85], [47.94, 63.4], [25.76, 63.4]], front: [[25.76, 21.85], [47.94, 21.85]] },
  {
    number: 4,
    cents: 22,
    color: '#5F7A5A',
    polygon: [[3.06, 21.85], [25.76, 21.85], [25.76, 63.4], [13.04, 63.4], [3.06, 60.06]],
    front: [[3.06, 21.85], [25.76, 21.85]],
  },
  {
    number: 5,
    cents: 22,
    color: '#C9A878',
    polygon: [[47.79, 0], [92.3, 0], [96.6, 7.45], [96.6, 18.79], [47.79, 18.79]],
    front: [[96.6, 18.79], [47.79, 18.79]],
  },
  { number: 6, cents: 22, color: '#B08A5A', polygon: [[0, 0], [47.79, 0], [47.79, 18.79], [0, 18.79]], front: [[47.79, 18.79], [0, 18.79]] },
  {
    number: 7,
    cents: 36,
    color: '#4F6B47',
    polygon: [[-45.9, 57.4], [0.5, 59.4], [14.9, 63.0], [11.5, 83.4], [-17.9, 83.4], [-50.3, 82.1]],
    front: [[-45.9, 57.4], [0.5, 59.4]],
  },
];

export function polygonArea(p: V[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[(i + 1) % p.length];
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a) / 2;
}

function frameOf(front: [V, V]): PlotFrame {
  const [a, b] = front;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ux: V = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const uy: V = [-ux[1], ux[0]]; // left normal = into the plot
  return { origin: a, ux, uy };
}

export const ESTATE_PLOTS: Plot[] = SPECS.map((s) => {
  const quotedSqft = s.cents * SQFT_PER_CENT;
  const drawingSqft = polygonArea(s.polygon) * SQM_TO_SQFT;
  return {
    id: `plot${s.number}`,
    label: `Plot ${s.number}`,
    number: s.number,
    cents: s.cents,
    // Price follows the quotation; planning uses the surveyed polygon.
    sqft: quotedSqft,
    drawingSqft,
    acres: quotedSqft / 43_560,
    // acres × pricePerAcre = quoted sq.ft. × ₹247.80 (incl. GST)
    pricePerAcre: 43_560 * RATE_WITH_GST,
    appreciationPct: LAND_APPRECIATION_PCT,
    ratePerSqft: RATE_PER_SQFT,
    gstPct: GST_PCT,
    color: s.color,
    polygon: s.polygon,
    frame: frameOf(s.front),
  };
});

export const ESTATE_TOTAL_CENTS = SPECS.reduce((s, p) => s + p.cents, 0); // 186
export const ESTATE_TOTAL_SQFT = ESTATE_TOTAL_CENTS * SQFT_PER_CENT; // 81,021.60

export interface PlotCommercials {
  base: number;
  gst: number;
  total: number;
}

export function plotCommercials(plot: Plot): PlotCommercials {
  const sqft = plot.sqft ?? plot.acres * 43_560;
  const rate = plot.ratePerSqft ?? plot.pricePerAcre / 43_560;
  const base = sqft * rate;
  const gst = base * ((plot.gstPct ?? 0) / 100);
  return { base, gst, total: base + gst };
}

/** Internal roads (metres, same frame as the plots). */
export const ESTATE_ROADS: V[][] = [
  // main road between the middle row and plots 5 & 6
  [[0, 18.79], [99.65, 18.79], [99.65, 21.85], [0, 21.85]],
  // west road along plot 4, up to plot 7
  [[0, 21.85], [3.06, 21.85], [3.06, 59.4], [0.5, 59.4], [0, 59.38]],
  // spur and diagonal road along plot 1 to the entrance
  [[96.6, 7.45], [96.6, 18.79], [99.65, 18.79], [99.65, 15.2], [143.9, 27.2], [144.7, 24.1], [100.5, 12.1], [99.8, 7.45]],
];
export const ESTATE_BOREWELL: V = [4.6, 23.4];
export const ESTATE_ENTRY: { at: V; facing: V } = { at: [98.2, 7.9], facing: [0, -1] };

/** Estate extents (metres) */
export const ESTATE_BOUNDS = (() => {
  const pts = [...SPECS.flatMap((s) => s.polygon), ...ESTATE_ROADS.flat()];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
})();
