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

const GAP = 4;
export function PlotPicker() {
  const plots = useEstateStore((s) => s.plots);
  const plotId = useEstateStore((s) => s.plotId);
  const plans = useEstateStore((s) => s.plans);
  const selections = useEstateStore((s) => s.selections);
  const setPlot = useEstateStore((s) => s.setPlot);
  const at = plots.findIndex((p) => p.id === plotId);
  return (
    <div className="plots glass-panel h-full" role="tablist" aria-label="Choose a plot">
      <div className="relative m-1.5 flex h-[calc(100%-12px)]" style={{ gap: GAP }}>
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 rounded-xl bg-forest-900 shadow-lg transition-transform duration-300 ease-out"
          style={{ width: `calc((100% - ${GAP * (plots.length - 1)}px) / ${plots.length})`, transform: `translateX(calc(${at} * (100% + ${GAP}px)))` }}
        />
        {plots.map((p) => {
          const active = p.id === plotId;
          const units = Object.values((active ? selections : plans[p.id]?.selections) ?? {}).reduce((a, b) => a + b, 0);
          const sub = units ? `${units} unit${units > 1 ? 's' : ''}` : p.cents ? `${p.cents} cents` : '';
          return (
            <button
              key={p.id}
              role="tab"
              aria-selected={active}
              aria-label={`${p.label}, ${sub}`}
              onClick={() => setPlot(p.id)}
              data-testid={`plot-${p.id}`}
              className={`relative flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-2 rounded-xl transition-colors duration-200 ${active ? 'text-ivory' : 'text-forest-900 hover:bg-white/50'}`}
            >
              <span className="plots-shape relative">
                <Outline plot={p} active={active} />
              </span>
              <span className="plots-name relative text-left leading-tight">
                <span className="block whitespace-nowrap text-sm font-semibold">{p.number ? `Plot ${p.number}` : p.label}</span>
                <span className={`num block whitespace-nowrap text-xs ${active ? 'text-ivory/85' : 'text-forest-900/75'}`}>{sub}</span>
              </span>
              {/* narrow phones: just the number, with a dot once something is planned */}
              <span className="plots-number num relative text-lg font-bold">
                {p.number ?? p.label}
                {units > 0 && <i className={`absolute -right-2.5 top-0.5 h-2 w-2 rounded-full ${active ? 'bg-gold-300' : 'bg-forest-700'}`} />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
