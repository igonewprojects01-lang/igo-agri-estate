import { motion } from 'framer-motion';
import { memo, useEffect, useMemo, useRef } from 'react';
import { projectMetrics } from '../../engine/finance';
import { fits, fitsOnEmpty, maxAdditional } from '../../engine/packing';
import { usePlot } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { Project } from '../../types';
import { formatINR, formatMonths, formatNum, formatPct } from '../../utils/format';
import { IconMinus, IconPlus, IconSheet } from '../icons';

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-forest-900/45">{label}</div>
      <div className={`num text-[13px] ${strong ? 'font-semibold text-forest-700' : 'font-medium'}`}>{value}</div>
    </div>
  );
}

export const ProjectCard = memo(function ProjectCard({ project }: { project: Project }) {
  const plot = usePlot();
  const projects = useEstateStore((s) => s.projects);
  const selections = useEstateStore((s) => s.selections);
  const scenario = useEstateStore((s) => s.scenario);
  const share = useEstateStore((s) => s.share);
  const highlighted = useEstateStore((s) => s.highlightProjectId === project.id);
  const addUnit = useEstateStore((s) => s.addUnit);
  const removeUnit = useEstateStore((s) => s.removeUnit);
  const removeProject = useEstateStore((s) => s.removeProject);
  const highlightProject = useEstateStore((s) => s.highlightProject);
  const openDrawer = useEstateStore((s) => s.openDrawer);
  const ref = useRef<HTMLDivElement>(null);

  const qty = selections[project.id] ?? 0;
  const m = useMemo(() => projectMetrics(project, scenario, share), [project, scenario, share]);
  const canAdd = useMemo(() => fits(plot, projects, { ...selections, [project.id]: qty + 1 }), [plot, projects, selections, project.id, qty]);
  const more = useMemo(() => (qty > 0 && canAdd ? maxAdditional(plot, projects, selections, project.id, 99) : 0), [qty, canAdd, plot, projects, selections, project.id]);
  // When it does not fit: is the plot just full (room can be made), or is the unit too big for this plot?
  const plotFull = useMemo(() => !canAdd && fitsOnEmpty(plot, projects, project.id), [canAdd, plot, projects, project.id]);
  const makeRoom = useEstateStore((s) => s.makeRoom);
  const area = project.widthFt * project.depthFt;

  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [highlighted]);

  return (
    <motion.div
      ref={ref}
      layout
      data-testid={`card-${project.id}`}
      onMouseEnter={() => qty > 0 && highlightProject(project.id)}
      className={`relative scroll-mb-6 scroll-mt-4 rounded-2xl border bg-white/80 p-3.5 [@media(min-height:880px)]:scroll-mt-[380px] transition-shadow ${highlighted ? 'border-transparent shadow-gold' : qty > 0 ? 'border-forest-700/30 shadow-glass' : 'border-forest-900/10 hover:shadow-glass'}`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 h-10 w-1.5 shrink-0 rounded-full" style={{ background: project.accent }} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-forest-900/[0.06] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-forest-700">{project.category}</span>
            {!project.fromSheet && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600">Indicative</span>}
            {qty > 0 && <span className="num rounded-full bg-forest-900 px-2 py-0.5 text-[10px] font-semibold text-gold-400">×{qty} on estate</span>}
            {!canAdd && qty === 0 &&
              (plotFull ? (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200" data-testid={`full-${project.id}`} title="Fits on this plot, but the current plan already uses the space">
                  Plot full — make room
                </span>
              ) : (
                <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700 ring-1 ring-red-200" data-testid={`nofit-${project.id}`}>
                  Insufficient Land Area
                </span>
              ))}
          </div>
          <h3 className="mt-1 truncate text-[15px] font-semibold">{project.name}</h3>
          <div className="num text-[11px] text-forest-900/55">
            {project.areaModule
              ? `${formatNum(area / 435.6)} cents · ${formatNum(area)} sq.ft. module (shaped to the plot)`
              : `${formatNum(area)} sq.ft. unit · ${formatNum(project.widthFt)} × ${formatNum(project.depthFt)} ft`}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl bg-forest-900/[0.035] px-3 py-2">
        <Stat label={project.exGst ? 'Cost excl. GST' : 'Project Cost'} value={formatINR(project.cost)} />
        <Stat label="Profit / yr" value={formatINR(m.avgInvestor)} strong />
        <Stat label="Payback" value={formatMonths(m.paybackMonths)} />
        <Stat label="ROI / yr" value={formatPct(m.roiPct)} strong />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {qty === 0 ? (
          plotFull ? (
            <button
              onClick={() => makeRoom(project.id)}
              data-testid={`makeroom-${project.id}`}
              title="Removes crop modules from this plot until this unit fits"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 active:scale-[0.98]"
            >
              <IconPlus width={14} height={14} /> Make room &amp; add
            </button>
          ) : (
            <button
              onClick={() => addUnit(project.id)}
              disabled={!canAdd}
              data-testid={`add-${project.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-3.5 py-2 text-xs font-semibold text-ivory transition hover:bg-forest-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-forest-900/25"
            >
              <IconPlus width={14} height={14} /> Add to Estate
            </button>
          )
        ) : (
          <>
            <div className="inline-flex items-center rounded-xl bg-forest-900 p-1 text-ivory">
              <button onClick={() => removeUnit(project.id)} className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10" aria-label="Remove one unit" data-testid={`dec-${project.id}`}>
                <IconMinus width={14} height={14} />
              </button>
              <span className="num w-8 text-center text-sm font-semibold" data-testid={`qty-${project.id}`}>
                {qty}
              </span>
              <button
                onClick={() => addUnit(project.id)}
                disabled={!canAdd}
                className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10 disabled:opacity-30"
                aria-label="Add one unit"
                data-testid={`inc-${project.id}`}
              >
                <IconPlus width={14} height={14} />
              </button>
            </div>
            <span className={`num text-[11px] ${canAdd ? 'text-forest-900/50' : plotFull ? 'font-semibold text-amber-700' : 'font-semibold text-red-700'}`}>
              {canAdd ? `room for ${more >= 99 ? '99+' : more} more` : plotFull ? 'Plot full' : 'Insufficient Land Area'}
            </span>
            {plotFull && (
              <button onClick={() => makeRoom(project.id)} className="rounded-lg px-2 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-50" data-testid={`makeroom-${project.id}`}>
                Make room
              </button>
            )}
            <button onClick={() => removeProject(project.id)} className="ml-auto rounded-lg px-2 py-1 text-[11px] font-medium text-forest-900/55 hover:bg-forest-900/5 hover:text-red-700" data-testid={`remove-${project.id}`}>
              Remove
            </button>
          </>
        )}
        <button
          onClick={() => openDrawer(project.id)}
          className={`${qty === 0 ? 'ml-auto' : ''} inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-gold-500/60 px-3 py-2 text-xs font-semibold text-forest-800 transition hover:bg-gold-500/10`}
          data-testid={`roi-${project.id}`}
        >
          <IconSheet width={14} height={14} /> View ROI Sheet &amp; Drive Docs
        </button>
      </div>
    </motion.div>
  );
});
