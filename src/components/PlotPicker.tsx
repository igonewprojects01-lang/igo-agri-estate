import { motion } from 'framer-motion';
import { useEstateStore } from '../store/useEstateStore';
import type { Plot } from '../types';

/** The plot's real outline, fitted into a small box. */
function Outline({ plot, active }: { plot: Plot; active: boolean }) {
  const poly = plot.polygon ?? [];
  if (!poly.length) return null;
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = 28 / Math.max(x1 - x0, y1 - y0);
  const d = poly.map(([x, y]) => `${16 + (x - (x0 + x1) / 2) * s},${16 - (y - (y0 + y1) / 2) * s}`).join(' ');
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden>
      <polygon points={d} fill={active ? '#E8D3A8' : '#8FB25F'} stroke={active ? '#FFF6DF' : '#4F6B47'} strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

export function PlotPicker() {
  const plots = useEstateStore((s) => s.plots);
  const plotId = useEstateStore((s) => s.plotId);
  const plans = useEstateStore((s) => s.plans);
  const selections = useEstateStore((s) => s.selections);
  const setPlot = useEstateStore((s) => s.setPlot);
  return (
    <div className="glass-panel flex h-full gap-1.5 overflow-x-auto p-1.5" role="tablist" aria-label="Choose a plot">
      {plots.map((p) => {
        const active = p.id === plotId;
        const units = Object.values((active ? selections : plans[p.id]?.selections) ?? {}).reduce((a, b) => a + b, 0);
        return (
          <button
            key={p.id}
            role="tab"
            aria-selected={active}
            onClick={() => setPlot(p.id)}
            data-testid={`plot-${p.id}`}
            className={`relative flex min-h-[52px] min-w-[112px] flex-1 items-center justify-center gap-2 rounded-xl px-2 transition ${active ? 'text-ivory' : 'text-forest-900 hover:bg-white/50'}`}
          >
            {active && <motion.span layoutId="plot-pill" className="absolute inset-0 rounded-xl bg-forest-900 shadow-lg" transition={{ type: 'spring', stiffness: 460, damping: 38 }} />}
            <span className="relative">
              <Outline plot={p} active={active} />
            </span>
            <span className="relative text-left leading-tight">
              <span className="block whitespace-nowrap text-sm font-semibold">{p.number ? `Plot ${p.number}` : p.label}</span>
              <span className={`num block whitespace-nowrap text-xs ${active ? 'text-ivory/75' : 'text-forest-900/65'}`}>{units ? `${units} unit${units > 1 ? 's' : ''}` : p.cents ? `${p.cents} cents` : ''}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
