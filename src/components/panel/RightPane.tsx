import { useMemo, useState } from 'react';
import { PRESETS } from '../../data/projectsData';
import { useEstateStore } from '../../store/useEstateStore';
import { CashflowSection } from './CashflowSection';
import { Controls } from './Controls';
import { FinancialSummary } from './FinancialSummary';
import { EnquireButton } from './EnquireButton';
import { ProjectCard } from './ProjectCard';

export function RightPane() {
  const projects = useEstateStore((s) => s.projects);
  const selections = useEstateStore((s) => s.selections);
  const presetId = useEstateStore((s) => s.presetId);
  const loadPreset = useEstateStore((s) => s.loadPreset);
  const [cat, setCat] = useState('All');

  const categories = useMemo(() => ['All', 'On this plot', ...Array.from(new Set(projects.map((p) => p.category)))], [projects]);
  const shown = useMemo(() => {
    const list = cat === 'All' ? projects : cat === 'On this plot' ? projects.filter((p) => (selections[p.id] ?? 0) > 0) : projects.filter((p) => p.category === cat);
    // Selected projects first, catalogue order otherwise.
    return [...list].sort((a, b) => Number((selections[b.id] ?? 0) > 0) - Number((selections[a.id] ?? 0) > 0));
  }, [projects, selections, cat]);

  return (
    <div className="pb-10">
      <FinancialSummary />
      <EnquireButton />
      <Controls />

      <section className="mt-8 px-5">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold">Choose projects</h2>
            <p className="text-[13px] text-forest-900/55">{projects.length} IGO projects · added units are placed on the plot</p>
          </div>
          <label className="flex items-center gap-2 text-xs text-forest-900/55">
            <span className="hidden sm:inline">Start from</span>
            <select
              value={presetId}
              onChange={(e) => loadPreset(e.target.value)}
              className="h-9 rounded-lg border border-forest-900/15 bg-white px-2 text-[13px] font-medium text-forest-900"
              data-testid="preset-select"
              id="preset-select"
            >
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id === 'custom' ? 'Bare land' : p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium transition ${c === cat ? 'bg-forest-900 text-ivory' : 'bg-white/70 text-forest-900/70 ring-1 ring-forest-900/10 hover:bg-white'}`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="space-y-3">
          {shown.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
          {!shown.length && <div className="rounded-2xl border border-dashed border-forest-900/20 p-6 text-center text-sm text-forest-900/50">No projects on this plot yet. Add one from All.</div>}
        </div>
      </section>

      <CashflowSection />
    </div>
  );
}
