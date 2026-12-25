import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { projectPnl } from '../engine/finance';
import { Paused } from '../store/useEstateStore';
import type { Project } from '../types';
import { keepsViews } from '../utils/device';
import { formatINR } from '../utils/format';
import { whenStill } from '../utils/still';
import { ProjectSpin } from './ProjectSpin';

const ProjectModel3D = lazy(() => import('./canvas/ProjectModel3D'));

const base = `${import.meta.env.BASE_URL}media/`;
/** Goat and sea bass are cut from the IGO Agri Estate film; the crab clip is filmed in the same realistic 3D estate. */
const CLIPS: Record<string, { sound: boolean }> = {
  goat: { sound: true },
  'seabass-tank': { sound: true },
  'mud-crab': { sound: false },
};
const FILE: Record<string, string> = { goat: 'goat', 'seabass-tank': 'seabass', 'mud-crab': 'crab' };

export const projectStill = (id: string) => (FILE[id] ? `${base}${FILE[id]}.jpg` : null);

class Guard extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** True while the element is on screen, so off-screen video and 3D stop using power. */
function useOnScreen<T extends Element>() {
  const ref = useRef<T>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold: 0.15 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return [ref, on] as const;
}

function Clip({ project, play }: { project: Project; play: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(true);
  const [held, setHeld] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const file = FILE[project.id];

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (!play || held) return v.pause();
    return whenStill(() => void v.play().catch(() => undefined));
  }, [play, held]);

  // Plays at once from the button: a phone that saves power only starts a film when it is asked to
  const toggle = () => {
    setHeld(!paused);
    if (paused) void video.current?.play().catch(() => undefined);
  };

  const btn = 'inline-flex h-11 items-center gap-2 rounded-xl bg-forest-950/75 px-2.5 text-sm font-semibold text-ivory hover:bg-forest-950 sm:px-3.5';
  return (
    <>
      <video ref={video} src={`${base}${file}.mp4`} poster={`${base}${file}.jpg`} muted={muted} loop playsInline preload="metadata" className="h-full w-full object-cover" onPlay={() => setPaused(false)} onPause={() => setPaused(true)} aria-label={`3D film of ${project.name}`} />
      <div className="absolute right-2 top-2 flex gap-1.5 sm:right-3 sm:top-3 sm:gap-2">
        {CLIPS[project.id].sound && (
          <button className={btn} onClick={() => setMuted((m) => !m)} aria-pressed={!muted}>
            {muted ? 'Sound on' : 'Mute'}
          </button>
        )}
        <button className={btn} onClick={toggle}>
          {paused ? 'Play' : 'Pause'}
        </button>
      </div>
    </>
  );
}

/** Film and rotatable 3D model of one project, with its yearly sales and profit. */
export function ProjectMedia({ project, className = '' }: { project: Project; className?: string }) {
  const hasClip = Boolean(CLIPS[project.id]);
  const [mode, setMode] = useState<'film' | '3d'>(hasClip ? 'film' : '3d');
  const [ref, on] = useOnScreen<HTMLDivElement>();
  // The model is built once, while the page stands still. Out of view it rests; phones free its memory.
  const [built, setBuilt] = useState(false);
  const wanted = mode === '3d' && (on || (built && keepsViews()));
  useEffect(() => {
    if (!wanted) return setBuilt(false);
    return whenStill(() => setBuilt(true));
  }, [wanted]);
  const y1 = projectPnl(project, 'base', 'self')[0];
  const still = projectStill(project.id);

  return (
    <div ref={ref} className={`relative overflow-hidden bg-forest-950 ${className}`} data-testid={`media-${project.id}`}>
      {mode === 'film' && hasClip ? (
        <Clip project={project} play={on} />
      ) : (
        built &&
        (FILE[project.id] ? (
          <ProjectSpin url={`${base}${FILE[project.id]}-spin.mp4`} still={`${base}${FILE[project.id]}-spin.jpg`} name={project.name} active={on} />
        ) : (
          <Guard fallback={still ? <img src={still} alt={project.name} className="h-full w-full object-cover" /> : null}>
            <Suspense fallback={<div className="grid h-full place-items-center text-sm text-ivory/85">Loading the 3D model…</div>}>
              <Paused.Provider value={!on}>
                <ProjectModel3D project={project} />
              </Paused.Provider>
            </Suspense>
          </Guard>
        ))
      )}

      {hasClip && (
        <div className="absolute left-2 top-2 flex rounded-xl bg-forest-950/75 p-1 sm:left-3 sm:top-3" role="tablist" aria-label={`${project.name}: film or 3D`}>
          {(
            [
              ['film', '3D film'],
              ['3d', 'Rotate it'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)} data-testid={`${k}-${project.id}`} className={`h-9 rounded-lg px-2.5 text-sm font-semibold transition sm:px-3.5 ${mode === k ? 'bg-ivory text-forest-950' : 'text-ivory/90 hover:text-white'}`}>
              {l}
            </button>
          ))}
        </div>
      )}

      {/* the IGO film already shows these figures on screen */}
      {(mode === '3d' || !CLIPS[project.id]?.sound) && (
        <div className="num pointer-events-none absolute bottom-3 right-3 rounded-xl bg-forest-950/80 px-3 py-2 text-ivory max-sm:left-3 max-sm:flex max-sm:justify-between max-sm:gap-3 sm:px-4 sm:py-3">
          <div className="flex items-baseline justify-between gap-6 text-sm max-sm:flex-col max-sm:gap-0 max-sm:text-xs">
            <span className="text-ivory/85">Sales a year</span>
            <span className="text-base font-semibold">{formatINR(y1.revenue)}</span>
          </div>
          <div className="flex items-baseline sm:mt-1 justify-between gap-6 text-sm max-sm:flex-col max-sm:gap-0 max-sm:text-xs">
            <span className="text-ivory/85">Profit a year</span>
            <span className="text-lg font-bold text-gold-300">{formatINR(y1.netProfit)}</span>
          </div>
        </div>
      )}
      {mode === '3d' && <div className="pointer-events-none absolute bottom-3 left-3 hidden rounded-lg bg-forest-950/70 px-3 py-1.5 text-[13px] text-ivory sm:block">Drag to turn</div>}
    </div>
  );
}
