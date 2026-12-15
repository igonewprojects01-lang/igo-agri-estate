import { useMemo } from 'react';
import { ESTATE_BOUNDS, M_TO_FT } from '../../data/estatePlan';
import { computeLayout } from '../../engine/packing';
import { useEstateStore } from '../../store/useEstateStore';
import type { LayoutResult, Plot, Selections } from '../../types';

/** Scene units per foot (same as three-utils S; kept here so this module stays free of three.js). */
export const SCENE_PER_FT = 0.1;
const K = M_TO_FT * SCENE_PER_FT;
const CX = ((ESTATE_BOUNDS.minX + ESTATE_BOUNDS.maxX) / 2) * K;
const CZ = (-(ESTATE_BOUNDS.minY + ESTATE_BOUNDS.maxY) / 2) * K;

/** metres (x east, y north) → scene units, estate centred on the origin */
export const estateToScene = (x: number, y: number): [number, number] => [x * K - CX, -y * K - CZ];
export const EXT_X = (ESTATE_BOUNDS.maxX - ESTATE_BOUNDS.minX) * K;
export const EXT_Z = (ESTATE_BOUNDS.maxY - ESTATE_BOUNDS.minY) * K;
export const ESTATE_EXT = Math.max(EXT_X, EXT_Z);

export interface PlotPlacement {
  plot: Plot;
  layout: LayoutResult;
  pos: [number, number];
  rotY: number;
}

export function placePlot(plot: Plot, layout: LayoutResult): PlotPlacement | null {
  const f = layout.site.frame;
  if (!f) return null;
  const { widthFt: W, depthFt: D } = layout.site;
  const lx = (W / 2 + f.shift[0]) / M_TO_FT;
  const ly = (D / 2 + f.shift[1]) / M_TO_FT;
  const gx = f.origin[0] + lx * f.ux[0] + ly * f.uy[0];
  const gy = f.origin[1] + lx * f.ux[1] + ly * f.uy[1];
  return { plot, layout, pos: estateToScene(gx, gy), rotY: Math.atan2(f.ux[1], f.ux[0]) };
}

/** Every plot with its current plan, placed on the estate. */
export function useEstatePlacements(): PlotPlacement[] {
  const plots = useEstateStore((s) => s.plots);
  const plans = useEstateStore((s) => s.plans);
  const plotId = useEstateStore((s) => s.plotId);
  const selections = useEstateStore((s) => s.selections);
  const projects = useEstateStore((s) => s.projects);
  return useMemo(
    () =>
      plots
        .map((p) => {
          const sel: Selections = p.id === plotId ? selections : plans[p.id]?.selections ?? {};
          return placePlot(p, computeLayout(p, projects, sel));
        })
        .filter((x): x is PlotPlacement => x !== null),
    [plots, plans, plotId, selections, projects],
  );
}

export interface TourShot {
  /** scene-space look-at point */
  target: [number, number, number];
  distance: number;
  /** degrees from horizontal */
  pitch: number;
  /** starting azimuth, degrees */
  yaw: number;
  /** slow orbit speed, deg/s */
  drift?: number;
}
