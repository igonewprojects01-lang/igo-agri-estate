/** Cover shown while a 3D view gets ready. The spinner is moved by the compositor, so it never freezes. */
export function Preparing({ done = false }: { done?: boolean }) {
  return (
    <div className={`pointer-events-none absolute inset-0 z-[36] grid place-items-center bg-gradient-to-b from-[#cfe3ee] to-[#b9c99a] transition-opacity duration-500 ${done ? 'opacity-0' : 'opacity-100'}`} aria-hidden={done}>
      <div className="flex items-center gap-3 rounded-full bg-white/90 px-4 py-2 text-sm text-forest-900 shadow">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-forest-700 border-t-transparent" /> Preparing the 3D view…
      </div>
    </div>
  );
}
