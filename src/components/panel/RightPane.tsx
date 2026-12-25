import { useMemo } from 'react';
import { usePlot } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import { ProjectCard } from './ProjectCard';

/** Heading of the project side, on the same row as the plot picker. */
export function ProjectsHead() {
  const plot = usePlot();
  const any = useEstateStore((s) => Object.keys(s.selections).length > 0);
  const loadPreset = useEstateStore((s) => s.loadPreset);
  return (
    <div className="glass-panel flex h-full min-h-[64px] items-center justify-between gap-2 px-4 md:px-3 lg:px-4">
      <h2 className="font-display text-lg font-bold leading-tight lg:text-xl">Projects for {plot.label}</h2>
      {any && (
        <button onClick={() => loadPreset('custom')} className="min-h-[40px] shrink-0 rounded-lg px-2.5 text-sm font-semibold text-forest-700 hover:bg-white/60" data-testid="clear-plot">
          Clear all
        </button>
      )}
    </div>
  );
}

export function RightPane() {
  const projects = useEstateStore((s) => s.projects);
  // Livestock first, then aquaculture
  const list = useMemo(() => [...projects].sort((a, b) => b.category.localeCompare(a.category)), [projects]);
  return (
    <div className="space-y-2 p-2">
      {list.map((p) => (
        <ProjectCard key={p.id} project={p} />
      ))}
    </div>
  );
}
