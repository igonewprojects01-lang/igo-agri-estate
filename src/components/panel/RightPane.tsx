import { useMemo, useState } from 'react';
import { useEstateStore } from '../../store/useEstateStore';
import { CashflowSection } from './CashflowSection';
import { Controls } from './Controls';
import { FinancialSummary } from './FinancialSummary';
import { ProjectCard } from './ProjectCard';

export function RightPane() {
  const projects = useEstateStore((s) => s.projects);
  const selections = useEstateStore((s) => s.selections);
  const [cat, setCat] = useState('All');

  const categories = useMemo(() => ['All', 'On Estate', ...Array.from(new Set(projects.map((p) => p.category)))], [projects]);
  const shown = useMemo(() => {
    const list = cat === 'All' ? projects : cat === 'On Estate' ? projects.filter((p) => (selections[p.id] ?? 0) > 0) : projects.filter((p) => p.category === cat);
    // Selected projects first, catalogue order otherwise.
    return [...list].sort((a, b) => Number((selections[b.id] ?? 0) > 0) - Number((selections[a.id] ?? 0) > 0));
  }, [projects, selections, cat]);

  return (
    <div className="pb-10">
      <FinancialSummary />
      <Controls />

      <section className="mt-5 px-4">
        <div className="mb-2 flex items-end justify-between">
          <div>
            <div className="eyebrow text-gold-600">Project Catalogue</div>
            <h2 className="font-display text-lg font-bold">Turnkey IGO-managed projects</h2>
          </div>
          <span className="num text-xs text-forest-900/50">{projects.length} projects</span>
        </div>
        <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition ${c === cat ? 'bg-forest-900 text-ivory' : 'bg-white/70 text-forest-900/70 ring-1 ring-forest-900/10 hover:bg-white'}`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="space-y-3">
          {shown.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
          {!shown.length && <div className="rounded-2xl border border-dashed border-forest-900/20 p-6 text-center text-sm text-forest-900/50">No projects on the estate yet.</div>}
        </div>
      </section>

      <CashflowSection />
    </div>
  );
}
