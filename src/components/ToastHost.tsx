import { AnimatePresence, motion } from 'framer-motion';
import { useEstateStore } from '../store/useEstateStore';

const TONES = {
  info: 'border-white/15 bg-forest-900/95 text-ivory',
  success: 'border-emerald-300/30 bg-forest-900/95 text-ivory',
  warn: 'border-gold-500/50 bg-forest-950/95 text-gold-300',
  error: 'border-red-300/40 bg-[#3A1410]/95 text-red-100',
};

export function ToastHost() {
  const toast = useEstateStore((s) => s.toast);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            data-testid="toast"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10 }}
            className={`max-w-xl rounded-2xl border px-4 py-2.5 text-sm shadow-2xl backdrop-blur ${TONES[toast.tone]}`}
          >
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
