import { memo, useMemo } from 'react';
import { projectMetrics } from '../../engine/finance';
import { fits, fitsOnEmpty, maxAdditional } from '../../engine/packing';
import { usePlot } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { Project } from '../../types';
import { formatINR, formatMonths, formatNum } from '../../utils/format';
import { projectStill } from '../ProjectMedia';
import { IconMinus, IconPlus } from '../icons';

/** On phones the layout sits above the list, so bring it into view after adding. */
const showLayout = () => {
  if (window.innerWidth < 1024) document.getElementById('estate-layout')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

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
  const add = () => {
    addUnit(project.id);
    showLayout();
  };

  const facts: [string, string][] = [
    [project.exGst ? 'Cost + GST' : 'Cost', formatINR(project.cost)],
    ['Profit a year', formatINR(m.avgInvestor)],
    ['Payback', formatMonths(m.paybackMonths)],
  ];

  return (
    <article data-testid={`card-${project.id}`} className={`overflow-hidden rounded-2xl border bg-white/75 transition ${qty > 0 ? 'border-forest-700/60 ring-2 ring-forest-700/25' : 'border-white/80 hover:bg-white/90'}`}>
      <div className="flex items-center gap-3 p-2.5">
        <button onClick={() => openDrawer(project.id)} className="relative h-[76px] w-[92px] shrink-0 overflow-hidden rounded-xl bg-forest-900" aria-label={`Watch ${project.name} in 3D`} data-testid={`watch-${project.id}`}>
          {projectStill(project.id) && <img src={projectStill(project.id)!} alt="" className="h-full w-full object-cover" />}
          <span className="absolute bottom-1.5 left-1.5 grid h-7 w-7 place-items-center rounded-full bg-white/95 text-forest-950 shadow">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold leading-snug">{project.name}</h3>
          <p className="num mt-0.5 text-[13px] leading-snug text-forest-900/70">
            {project.category}, {formatNum(project.widthFt)} × {formatNum(project.depthFt)} ft
          </p>
        </div>
        {qty > 0 ? (
          <div className="inline-flex shrink-0 items-center rounded-xl bg-forest-900 text-ivory">
            <button onClick={() => removeUnit(project.id)} className="grid h-11 w-9 place-items-center rounded-l-xl hover:bg-white/10" aria-label={`Remove one ${project.name} unit`} data-testid={`dec-${project.id}`}>
              <IconMinus />
            </button>
            <span className="num w-5 text-center font-semibold" data-testid={`qty-${project.id}`}>
              {qty}
            </span>
            <button onClick={add} disabled={!canAdd} className="grid h-11 w-9 place-items-center rounded-r-xl hover:bg-white/10 disabled:opacity-35" aria-label={`Add one ${project.name} unit`} data-testid={`inc-${project.id}`}>
              <IconPlus />
            </button>
          </div>
        ) : canAdd ? (
          <button onClick={add} data-testid={`add-${project.id}`} aria-label={`Add ${project.name} to ${plot.label}`} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-forest-900 px-4 text-sm font-semibold text-ivory transition hover:bg-forest-800 active:scale-[0.97]">
            <IconPlus /> Add
          </button>
        ) : null}
      </div>
      <dl className="num grid grid-cols-3 gap-2 border-t border-forest-900/10 px-3 py-2">
        {facts.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-forest-900/70">{k}</dt>
            <dd className="text-[15px] font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="num flex min-h-[36px] items-center justify-between gap-3 px-3 pb-1.5 text-[13px]">
        {qty > 0 ? (
          <span className="text-forest-900/75">{canAdd ? `Room for ${more} more on ${plot.label}` : `No room for more on ${plot.label}`}</span>
        ) : canAdd ? (
          <span className="text-forest-900/75">Fits on {plot.label}</span>
        ) : plotFull ? (
          <button
            onClick={() => {
              makeRoom(project.id);
              showLayout();
            }}
            data-testid={`makeroom-${project.id}`}
            title="Removes other units from this plot until this one fits"
            className="min-h-[36px] rounded-lg bg-gold-300/70 px-3 font-semibold text-forest-950 hover:bg-gold-300"
          >
            {plot.label} is full: make room
          </button>
        ) : (
          <span className="font-medium text-red-800" data-testid={`nofit-${project.id}`}>
            Too large for {plot.label}
          </span>
        )}
        <button onClick={() => openDrawer(project.id)} className="min-h-[36px] shrink-0 rounded-md font-semibold text-forest-700 underline decoration-forest-700/30 underline-offset-4 hover:decoration-forest-700" data-testid={`roi-${project.id}`}>
          Film, 3D and ROI
        </button>
      </div>
    </article>
  );
});
