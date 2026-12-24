import { whatsappUrl } from '../../data/contact';
import { SCENARIOS, SHARE_MODELS } from '../../data/projectsData';
import { useFinance, usePlot, useProjectMap } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import { formatINR, formatMonths } from '../../utils/format';

/** Opens WhatsApp with the visitor's plan written out, so the IGO team can reply to it directly. */
export function EnquireButton() {
  const plot = usePlot();
  const f = useFinance();
  const map = useProjectMap();
  const selections = useEstateStore((s) => s.selections);
  const scenario = useEstateStore((s) => s.scenario);
  const share = useEstateStore((s) => s.share);
  const items = Object.entries(selections).filter(([, n]) => n > 0);

  const lines = [
    'Hello IGO, I am interested in this plan at the IGO Agri Estate:',
    '',
    `${plot.label}${plot.cents ? ` (${plot.cents} cents)` : ''}`,
    ...(items.length ? items.map(([id, n]) => `- ${map.get(id)?.name ?? id} x ${n}`) : ['No projects chosen yet']),
    '',
    `Land incl. GST: ${formatINR(f.landCost)}`,
    ...(items.length
      ? [`Projects: ${formatINR(f.projectsCost)}`, `Total: ${formatINR(f.totalInvestment)}`, `Estimated year-1 profit: ${formatINR(f.year1Net)}`, `Payback: ${formatMonths(f.paybackMonthsTotal)}`, `Basis: ${SCENARIOS[scenario].label}, ${SHARE_MODELS[share].label}`]
      : []),
  ];
  return (
    <div className="px-5 pb-1">
      <a href={whatsappUrl(lines.join('\n'))} target="_blank" rel="noopener" className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#1F7A4D] px-4 text-[15px] font-semibold text-white transition hover:bg-[#18643F]" data-testid="enquire-btn">
        {items.length ? 'Send this plan to IGO on WhatsApp' : 'Ask IGO about this plot on WhatsApp'}
      </a>
    </div>
  );
}
