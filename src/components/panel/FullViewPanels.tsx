import { useFinance, usePlot } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import { formatINR } from '../../utils/format';
import { IconX } from '../icons';
import { CostPanel } from './CostPanel';
import { RightPane } from './RightPane';

const CHIP = 'fixed z-[85] inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-forest-900 px-5 text-sm font-semibold text-ivory shadow-xl ring-1 ring-white/40 hover:bg-forest-800';
/** Nearly solid, no blur: the 3D view moves behind these and re-blurring it every frame would slow it down. */
const SHEET = 'fixed overflow-hidden rounded-[20px] border border-white/80 bg-[#F3F7E9]/95 shadow-[0_24px_60px_-20px_rgba(22,40,18,0.7)]';

interface Props {
  side: boolean;
  setSide: (v: boolean) => void;
  cost: boolean;
  setCost: (v: boolean) => void;
  onDetails: () => void;
}

/** Full view: projects pop up at the side and costs below, so planning goes on without leaving full screen. */
export function FullViewPanels({ side, setSide, cost, setCost, onDetails }: Props) {
  const plots = useEstateStore((s) => s.plots);
  const plot = usePlot();
  const setPlot = useEstateStore((s) => s.setPlot);
  const any = useEstateStore((s) => Object.keys(s.selections).length > 0);
  const loadPreset = useEstateStore((s) => s.loadPreset);
  const f = useFinance();
  const avg = f.rows.slice(1).reduce((a, r) => a + r.investorProfit, 0) / 5;

  return (
    <>
      {side ? (
        <aside aria-label="Projects" data-testid="full-projects" className={`${SHEET} inset-x-2 bottom-2 z-[85] flex h-[48dvh] flex-col md:inset-x-auto md:bottom-3 md:right-3 md:top-3 md:h-auto md:w-[var(--side-w)]`}>
          <div className="shrink-0 border-b border-forest-900/10 px-3 pb-2.5 pt-1.5">
            <div className="flex items-center gap-1">
              <h2 className="flex-1 font-display text-lg font-bold leading-tight">Projects for {plot.label}</h2>
              {any && (
                <button onClick={() => loadPreset('custom')} className="min-h-[40px] rounded-lg px-2 text-sm font-semibold text-forest-700 hover:bg-white">
                  Clear all
                </button>
              )}
              <button onClick={() => setSide(false)} className="-mr-1.5 grid h-11 w-10 place-items-center rounded-xl hover:bg-white" aria-label="Hide projects">
                <IconX />
              </button>
            </div>
            <div className="flex gap-1" role="tablist" aria-label="Choose a plot">
              {plots.map((p) => (
                <button key={p.id} role="tab" aria-selected={p.id === plot.id} aria-label={p.label} onClick={() => setPlot(p.id)} className={`num h-10 flex-1 rounded-lg text-sm font-semibold ${p.id === plot.id ? 'bg-forest-900 text-ivory' : 'bg-white text-forest-900 hover:bg-[#E3EBCF]'}`}>
                  {p.number ?? p.label}
                </button>
              ))}
            </div>
            <div className="num mt-2 flex justify-between gap-3 text-[13px] md:hidden">
              <span>
                Investment <b>{formatINR(f.totalInvestment)}</b>
              </span>
              <span>
                Profit a year <b className="text-forest-700">{formatINR(avg)}</b>
              </span>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <RightPane />
          </div>
        </aside>
      ) : (
        <button onClick={() => setSide(true)} className={`${CHIP} right-3 ${cost ? 'bottom-3 md:bottom-[calc(var(--cost-h)+24px)]' : 'bottom-3'}`} data-testid="show-projects">
          Show projects
        </button>
      )}

      <div className="max-md:hidden">
        {cost ? (
          <section aria-label="Cost and profit" data-testid="full-cost" className={`${SHEET} bottom-3 left-3 z-[84] h-[var(--cost-h)] ${side ? 'right-[calc(var(--side-w)+24px)]' : 'right-3'}`}>
            <CostPanel onDetails={onDetails} onHide={() => setCost(false)} />
          </section>
        ) : (
          <button onClick={() => setCost(true)} className={`${CHIP} bottom-3 left-3`} data-testid="show-costs">
            Show cost and profit
          </button>
        )}
      </div>
    </>
  );
}
