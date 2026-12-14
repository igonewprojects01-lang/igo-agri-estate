import type { Plot } from '../types';

/**
 * IGO Agri Estate — 7-plot master plan.
 *
 * Commercials from the Agri Estate quotation:
 *   186 cents = 81,021.60 sq.ft. · 1 cent = 435.60 sq.ft.
 *   ₹210 / sq.ft. + 18% GST = ₹247.80 / sq.ft.
 *
 * Geometry from "Agriestate layout": the drawing labels its dimensions in ft, but
 * they only add up to the quoted cents as metres (e.g. plot 3: 22.18 × 41.55 m ≈ 22 cents),
 * so they are read as metres. Each plot is planned on an equivalent rectangle with
 * exactly the quoted area; widthFt is the side facing the internal road.
 *
 * Polygons are traced from the drawing in its own units (≈ 3.92 units per metre)
 * and only drive the master-plan view.
 */

export const SQFT_PER_CENT = 435.6;
export const RATE_PER_SQFT = 210;
export const GST_PCT = 18;
export const RATE_WITH_GST = RATE_PER_SQFT * (1 + GST_PCT / 100); // 247.80
export const LAND_APPRECIATION_PCT = 10;
const M_TO_FT = 3.28084;

interface PlotSpec {
  number: number;
  cents: number;
  /** Road-frontage side, metres (from the drawing) */
  frontM: number;
  color: string;
  polygon: [number, number][];
}

const SPECS: PlotSpec[] = [
  { number: 1, cents: 31, frontM: 46, color: '#8A9A5B', polygon: [[597, 645], [652, 632], [832, 640], [822, 712], [652, 758], [652, 720], [597, 720]] },
  { number: 2, cents: 31, frontM: 30.2, color: '#7BA070', polygon: [[447, 558], [537, 558], [537, 628], [597, 645], [597, 720], [447, 720]] },
  { number: 3, cents: 22, frontM: 21.43, color: '#A3B08A', polygon: [[360, 558], [447, 558], [447, 720], [360, 720]] },
  { number: 4, cents: 22, frontM: 23.3, color: '#5F7A5A', polygon: [[274, 575], [318, 558], [360, 558], [360, 720], [274, 720]] },
  { number: 5, cents: 22, frontM: 46.66, color: '#C9A878', polygon: [[447, 732], [640, 732], [640, 778], [622, 805], [447, 805]] },
  { number: 6, cents: 22, frontM: 47.79, color: '#B08A5A', polygon: [[260, 732], [447, 732], [447, 805], [260, 805]] },
  { number: 7, cents: 36, frontM: 58.3, color: '#4F6B47', polygon: [[48, 483], [190, 478], [305, 478], [318, 545], [262, 572], [80, 580]] },
];

export const ESTATE_PLOTS: Plot[] = SPECS.map((s) => {
  const sqft = s.cents * SQFT_PER_CENT;
  const widthFt = s.frontM * M_TO_FT;
  return {
    id: `plot${s.number}`,
    label: `Plot ${s.number}`,
    number: s.number,
    cents: s.cents,
    sqft,
    acres: sqft / 43_560,
    // acres × pricePerAcre = sq.ft. × ₹247.80 (incl. GST), so the finance engine needs no change.
    pricePerAcre: 43_560 * RATE_WITH_GST,
    appreciationPct: LAND_APPRECIATION_PCT,
    widthFt,
    depthFt: sqft / widthFt,
    ratePerSqft: RATE_PER_SQFT,
    gstPct: GST_PCT,
    color: s.color,
    polygon: s.polygon,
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

/** Master-plan drawing extras (drawing units). */
export const PLAN_VIEWBOX = { x: 30, y: 440, w: 830, h: 390 };
export const PLAN_ROADS: [number, number][][] = [
  // vertical road along the west side of plot 4, down to the estate road
  [[260, 572], [272, 572], [272, 720], [260, 720]],
  // main internal road between the middle row and plots 5 & 6
  [[260, 720], [652, 720], [652, 732], [260, 732]],
  // road spur and approach past plot 1 to the entrance (south-east)
  [[640, 732], [652, 732], [652, 760], [640, 778]],
  [[652, 760], [822, 714], [826, 726], [646, 776]],
];
export const PLAN_BOREWELL: [number, number] = [266, 712];
export const PLAN_ENTRY: [number, number] = [740, 752];
export const PLAN_UNITS_PER_M = 3.92;
