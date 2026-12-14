import { useMemo } from 'react';
import { computeFinance } from '../engine/finance';
import { computeLayout } from '../engine/packing';
import { useEstateStore } from './useEstateStore';

export function usePlot() {
  const plots = useEstateStore((s) => s.plots);
  const plotId = useEstateStore((s) => s.plotId);
  return useMemo(() => plots.find((p) => p.id === plotId) ?? plots[0], [plots, plotId]);
}

export function useLayout() {
  const plot = usePlot();
  const projects = useEstateStore((s) => s.projects);
  const selections = useEstateStore((s) => s.selections);
  return useMemo(() => computeLayout(plot, projects, selections), [plot, projects, selections]);
}

export function useFinance() {
  const plot = usePlot();
  const projects = useEstateStore((s) => s.projects);
  const selections = useEstateStore((s) => s.selections);
  const scenario = useEstateStore((s) => s.scenario);
  const share = useEstateStore((s) => s.share);
  return useMemo(() => computeFinance(plot, projects, selections, scenario, share), [plot, projects, selections, scenario, share]);
}

export function useProjectMap() {
  const projects = useEstateStore((s) => s.projects);
  return useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
}

/** Display palette per 3D model / category */
export const MODEL_COLORS: Record<string, string> = {
  goat: '#B7793F',
  polyhouse: '#5FA8D3',
  hydroponics: '#3FB68B',
  biofloc: '#2F7FC1',
  mushroom: '#C9B48A',
  orchard: '#C2417A',
};
