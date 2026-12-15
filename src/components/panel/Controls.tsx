import { SCENARIOS, SHARE_MODELS } from '../../data/projectsData';
import { useEstateStore } from '../../store/useEstateStore';
import type { Scenario, ShareModel } from '../../types';

function Choice<T extends string>({ id, label, value, options, onChange, hint }: { id: string; label: string; value: T; options: { key: T; label: string }[]; onChange: (v: T) => void; hint: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 text-xs font-medium text-forest-900/60">{label}</div>
      <div className="flex rounded-xl bg-forest-900/[0.06] p-1" role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const active = o.key === value;
          return (
            <button
              key={o.key}
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.key)}
              title={hint}
              className={`min-h-[36px] flex-1 rounded-lg px-2 text-[13px] font-medium transition ${active ? 'bg-white text-forest-950 shadow-sm' : 'text-forest-900/60 hover:text-forest-900'}`}
              data-testid={`${id}-${o.key}`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Controls() {
  const share = useEstateStore((s) => s.share);
  const setShare = useEstateStore((s) => s.setShare);
  const scenario = useEstateStore((s) => s.scenario);
  const setScenario = useEstateStore((s) => s.setScenario);

  return (
    <div className="mx-5 grid grid-cols-1 gap-4 rounded-2xl border border-forest-900/10 bg-white p-4 2xl:grid-cols-2">
      <Choice<ShareModel>
        id="share"
        label="Who runs the farm"
        value={share}
        onChange={setShare}
        hint={SHARE_MODELS[share].note}
        options={[
          { key: 'self', label: 'Self · 100%' },
          { key: 'igo80', label: 'IGO 80/20' },
          { key: 'igo70', label: 'IGO 70/30' },
        ]}
      />
      <Choice<Scenario>
        id="scenario"
        label="Yield outlook"
        value={scenario}
        onChange={setScenario}
        hint="Conservative takes 20% off every profit; optimistic adds 10%."
        options={(Object.keys(SCENARIOS) as Scenario[]).map((k) => ({ key: k, label: k === 'base' ? 'Base' : SCENARIOS[k].label }))}
      />
      <p className="text-xs leading-relaxed text-forest-900/55 2xl:col-span-2">{SHARE_MODELS[share].note}</p>
    </div>
  );
}
