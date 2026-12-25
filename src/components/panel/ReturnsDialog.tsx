import { useEffect, useRef } from 'react';
import { usePlot } from '../../store/selectors';
import { IconX } from '../icons';
import { CashflowSection } from './CashflowSection';
import { Controls } from './Controls';
import { FinancialSummary } from './FinancialSummary';

/** Five-year returns, profit share and yield outlook for the selected plot. */
export function ReturnsDialog({ onClose }: { onClose: () => void }) {
  const plot = usePlot();
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-forest-950/55 p-3 sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Returns for ${plot.label}`} onClick={(e) => e.stopPropagation()} className="flex max-h-full w-full max-w-[980px] flex-col overflow-hidden rounded-3xl bg-[#EEF2E2] shadow-2xl" data-testid="returns-dialog">
        <div className="flex items-center justify-between px-5 py-3">
          <h2 className="font-display text-2xl font-bold">Returns for {plot.label}</h2>
          <button ref={close} onClick={onClose} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-white/70" aria-label="Close">
            <IconX />
          </button>
        </div>
        <div className="grid gap-4 overflow-y-auto px-5 pb-5 md:grid-cols-2">
          <FinancialSummary />
          <Controls />
          <div className="md:col-span-2">
            <CashflowSection />
          </div>
        </div>
      </div>
    </div>
  );
}
