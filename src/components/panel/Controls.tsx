import { motion } from 'framer-motion';
import { SCENARIOS, SHARE_MODELS } from '../../data/projectsData';
import { useEstateStore } from '../../store/useEstateStore';
import type { Scenario, ShareModel } from '../../types';

function Segmented<T extends string>({ id, value, options, onChange }: { id: string; value: T; options: { key: T; label: string; sub?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg w-full bg-forest-900/[0.06]">
      {options.map((o) => {
        const active = o.key === value;
        return (
          <button key={o.key} onClick={() => onChange(o.key)} className={`seg-btn flex-1 ${active ? 'text-ivory' : 'text-forest-900/70 hover:text-forest-900'}`} data-testid={`${id}-${o.key}`}>
            {active && <motion.span layoutId={`${id}-pill`} className="absolute inset-0 rounded-lg bg-forest-900 shadow" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative block leading-tight">
              {o.label}
              {o.sub && <span className={`num block text-[10px] ${active ? 'text-gold-400' : 'text-forest-900/45'}`}>{o.sub}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Controls() {
  const share = useEstateStore((s) => s.share);
  const setShare = useEstateStore((s) => s.setShare);
  const scenario = useEstateStore((s) => s.scenario);
  const setScenario = useEstateStore((s) => s.setScenario);

  return (
    <div className="glass mx-4 rounded-3xl p-4">
      <div className="grid gap-4 2xl:grid-cols-2">
        <div>
          <div className="eyebrow mb-1.5 text-forest-900/60">Profit-Sharing Model</div>
          <Segmented<ShareModel>
            id="share"
            value={share}
            onChange={setShare}
            options={(Object.keys(SHARE_MODELS) as ShareModel[]).map((k) => ({ key: k, label: SHARE_MODELS[k].short, sub: k === 'self' ? 'Self-owned' : 'IGO managed' }))}
          />
          <p className="mt-1.5 text-[11px] leading-snug text-forest-900/55">{SHARE_MODELS[share].note}</p>
        </div>
        <div>
          <div className="eyebrow mb-1.5 text-forest-900/60">Yield Scenario</div>
          <Segmented<Scenario>
            id="scenario"
            value={scenario}
            onChange={setScenario}
            options={(Object.keys(SCENARIOS) as Scenario[]).map((k) => ({ key: k, label: SCENARIOS[k].label.split(' ')[0], sub: SCENARIOS[k].short }))}
          />
          <p className="mt-1.5 text-[11px] leading-snug text-forest-900/55">Applies {SCENARIOS[scenario].short === 'Base' ? 'base-case sheet yields' : `${SCENARIOS[scenario].short} to all project profits`}.</p>
        </div>
      </div>
    </div>
  );
}
