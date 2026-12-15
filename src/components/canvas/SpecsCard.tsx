import { motion } from 'framer-motion';
import { projectMetrics } from '../../engine/finance';
import { useProjectMap } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { PlacedUnit } from '../../types';
import { formatINR, formatMonths, formatNum, formatPct } from '../../utils/format';
import { IconSheet, IconX } from '../icons';

export function SpecsCard({ unit }: { unit: PlacedUnit }) {
  const map = useProjectMap();
  const scenario = useEstateStore((s) => s.scenario);
  const share = useEstateStore((s) => s.share);
  const qty = useEstateStore((s) => s.selections[unit.projectId] ?? 0);
  const selectUnit = useEstateStore((s) => s.selectUnit);
  const openDrawer = useEstateStore((s) => s.openDrawer);
  const p = map.get(unit.projectId);
  if (!p) return null;
  const m = projectMetrics(p, scenario, share);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="glass-dark pointer-events-auto w-64 rounded-2xl p-3 text-left shadow-2xl"
      data-testid="specs-tooltip"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-start gap-2">
        <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.accent }} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{p.name}</div>
          <div className="num text-[11px] text-ivory/60">
            Unit {unit.index + 1} of {qty} · {formatNum(unit.w)} × {formatNum(unit.d)} ft{unit.rotated ? ' · rotated' : ''}
          </div>
        </div>
        <button onClick={() => selectUnit(null)} className="rounded p-0.5 text-ivory/60 hover:text-ivory" aria-label="Close specs">
          <IconX width={14} height={14} />
        </button>
      </div>
      <div className="num mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        <span className="text-ivory/55">Footprint</span>
        <span className="text-right">{formatNum(unit.w * unit.d)} sq.ft.</span>
        <span className="text-ivory/55">Project cost{p.exGst ? ' (excl. GST)' : ''}</span>
        <span className="text-right">{formatINR(p.cost)}</span>
        <span className="text-ivory/55">Yr-1 profit</span>
        <span className="text-right font-semibold text-gold-400">{formatINR(m.investor[0])}</span>
        <span className="text-ivory/55">Payback · ROI</span>
        <span className="text-right">
          {formatMonths(m.paybackMonths)} · {formatPct(m.roiPct)}
        </span>
      </div>
      <button onClick={() => openDrawer(p.id)} className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-gold-500/90 py-1.5 text-[11px] font-semibold text-forest-950 hover:bg-gold-400">
        <IconSheet width={13} height={13} /> View ROI Sheet
      </button>
    </motion.div>
  );
}
