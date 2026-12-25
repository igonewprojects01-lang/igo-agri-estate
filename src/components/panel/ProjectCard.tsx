import { memo, useMemo } from 'react';
import { projectMetrics } from '../../engine/finance';
import { fits, fitsOnEmpty, maxAdditional } from '../../engine/packing';
import { usePlot } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { Project } from '../../types';
import { formatINR, formatMonths, formatNum } from '../../utils/format';
import { projectStill } from '../ProjectMedia';
import { IconMinus, IconPlus } from '../icons';

export const ProjectCard = memo(function ProjectCard({ project }: { project: Project }) {
  const plot = usePlot();
  const projects = useEstateStore((s) => s.projects);
  const selections = useEstateStore((s) => s.selections);
  const scenario = useEstateStore((s) => s.scenario);
  const share = useEstateStore((s) => s.share);
  const addUnit = useEstateStore((s) => s.addUnit);
  const removeUnit = useEstateStore((s) => s.removeUnit);
  const makeRoom = useEstateStore((s) => s.makeRoom);
  const openDrawer = useEstateStore((s) => s.openDrawer);

  const qty = selections[project.id] ?? 0;
  const m = useMemo(() => projectMetrics(project, scenario, share), [project, scenario, share]);
  const canAdd = useMemo(() => fits(plot, projects, { ...selections, [project.id]: qty + 1 }), [plot, projects, selections, project.id, qty]);
  const more = useMemo(() => (qty > 0 && canAdd ? maxAdditional(plot, projects, selections, project.id, 99) : 0), [qty, canAdd, plot, projects, selections, project.id]);
  // When it does not fit: is the plot just full (room can be made), or is the unit too big for this plot?
  const plotFull = useMemo(() => !canAdd && fitsOnEmpty(plot, projects, project.id), [canAdd, plot, projects, project.id]);
  const still = projectStill(project.id);

  const facts: [string, string][] = [
    [project.exGst ? 'Cost + GST' : 'Cost', formatINR(project.cost)],
    [share === 'self' ? 'Profit a year' : 'Your profit', formatINR(m.avgInvestor)],
    ['Payback', formatMonths(m.paybackMonths)],
  ];

  return (
    <article data-testid={`card-${project.id}`} className={`rounded-2xl border bg-white/75 p-2.5 transition ${qty > 0 ? 'border-forest-700/60 ring-2 ring-forest-700/30' : 'border-white/80 hover:bg-white/90'}`}>
      <div className="flex items-center gap-3">
        <button onClick={() => openDrawer(project.id)} className="relative h-[62px] w-[76px] shrink-0 overflow-hidden rounded-xl bg-forest-900 lg:w-[88px]" aria-label={`Watch ${project.name} in 3D`} data-testid={`watch-${project.id}`}>
          {still && <img src={still} alt="" className="h-full w-full object-cover" />}
          <span className="absolute bottom-1 left-1 grid h-6 w-6 place-items-center rounded-full bg-white/95 text-forest-950 shadow">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold leading-tight lg:text-base">{project.name}</h3>
          <p className="num text-[13px] leading-snug text-forest-900/80">
            {formatNum(project.widthFt)} × {formatNum(project.depthFt)} ft
          </p>
          <button onClick={() => openDrawer(project.id)} className="rounded text-[13px] font-semibold leading-snug text-forest-700 underline decoration-forest-700/40 underline-offset-[3px] hover:decoration-forest-700" data-testid={`roi-${project.id}`}>
            Film, 3D and ROI
          </button>
        </div>
      </div>

      <dl className="num mt-2 flex justify-between gap-2 border-t border-forest-900/10 pt-1.5">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-forest-900/80">{k}</dt>
            <dd className="text-[15px] font-semibold leading-tight">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-2 flex min-h-[42px] items-center gap-3">
        {qty > 0 ? (
          <>
            <div className="inline-flex shrink-0 items-center rounded-xl bg-forest-900 text-ivory">
              <button onClick={() => removeUnit(project.id)} className="grid h-[42px] w-11 place-items-center rounded-l-xl hover:bg-white/10" aria-label={`Remove one ${project.name} unit`} data-testid={`dec-${project.id}`}>
                <IconMinus />
              </button>
              <span className="num w-6 text-center font-semibold" data-testid={`qty-${project.id}`}>
                {qty}
              </span>
              <button onClick={() => addUnit(project.id)} disabled={!canAdd} className="grid h-[42px] w-11 place-items-center rounded-r-xl hover:bg-white/10 disabled:opacity-35" aria-label={`Add one ${project.name} unit`} data-testid={`inc-${project.id}`}>
                <IconPlus />
              </button>
            </div>
            <span className="num text-[13px] leading-tight text-forest-900/85">{canAdd ? `Room for ${more} more` : 'No room for more'}</span>
          </>
        ) : canAdd ? (
          <button onClick={() => addUnit(project.id)} data-testid={`add-${project.id}`} className="inline-flex h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-forest-900 text-sm font-semibold text-ivory transition hover:bg-forest-800 active:scale-[0.99]">
            <IconPlus /> Add to {plot.label}
          </button>
        ) : plotFull ? (
          <button onClick={() => makeRoom(project.id)} data-testid={`makeroom-${project.id}`} title="Removes other units from this plot until this one fits" className="h-[42px] w-full rounded-xl border border-gold-600 bg-gold-300/70 text-sm font-semibold text-forest-950 hover:bg-gold-300">
            {plot.label} is full. Make room
          </button>
        ) : (
          <p className="text-[13px] font-medium text-red-800" data-testid={`nofit-${project.id}`}>
            Too large for {plot.label}. Try another plot.
          </p>
        )}
      </div>
    </article>
  );
});
