import { useEffect, useRef, useState } from 'react';
import { whenStill } from '../utils/still';

const FPS = 30;
const FRAMES = 480;
const ROUND = FRAMES / FPS;

/** Loads the pictures as one file, so that turning never waits for the network. Falls back to the plain address. */
function useWholeFile(url: string) {
  const [src, setSrc] = useState<string | null>(null);
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    let made: string | null = null;
    const load = async () => {
      const r = await fetch(url, { signal: stop.signal });
      if (!r.ok || !r.body) throw new Error(String(r.status));
      const size = Number(r.headers.get('content-length')) || 0;
      const parts: Uint8Array[] = [];
      let got = 0;
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        if (size) setPct(Math.min(99, Math.round((got / size) * 100)));
      }
      if (stop.signal.aborted) return;
      made = URL.createObjectURL(new Blob(parts as BlobPart[], { type: 'video/mp4' }));
      setSrc(made);
    };
    load().catch(() => {
      if (!stop.signal.aborted) setSrc(url);
    });
    return () => {
      stop.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [url]);
  return { src, pct, failed: () => setSrc(url) };
}

/**
 * A photorealistic unit to turn by hand. It was photographed from 480 sides in IGO's own realistic 3D estate,
 * so every computer and phone shows it at full quality.
 */
export function ProjectSpin({ url, still, name, active }: { url: string; still: string; name: string; active: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const { src, pct, failed } = useWholeFile(url);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [auto, setAuto] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const turn = useRef({ at: 0, want: 0, speed: 0, x: 0, held: false, raf: 0 });

  useEffect(() => {
    const v = video.current;
    if (!v || !ready) return;
    if (!auto || !active) return v.pause();
    return whenStill(() => void v.play().catch(() => undefined));
  }, [auto, active, ready]);
  useEffect(() => () => cancelAnimationFrame(turn.current.raf), []);

  const step = () => {
    const v = video.current;
    const t = turn.current;
    if (!v) return;
    if (!t.held) {
      t.want += t.speed;
      t.speed *= 0.94;
    }
    t.at += (t.want - t.at) * 0.35;
    const frame = ((Math.round(t.at) % FRAMES) + FRAMES) % FRAMES;
    const time = (frame + 0.5) / FPS;
    if (!v.seeking && Math.abs(v.currentTime - time) > 0.01) v.currentTime = time;
    const settled = !t.held && Math.abs(t.speed) < 0.05 && Math.abs(t.want - t.at) < 0.4;
    t.raf = settled && !v.seeking ? 0 : requestAnimationFrame(step);
  };
  const begin = () => {
    const v = video.current;
    const t = turn.current;
    setAuto(false);
    if (!v || t.raf) return;
    v.pause();
    t.at = t.want = (v.currentTime % ROUND) * FPS;
    t.raf = requestAnimationFrame(step);
  };
  const nudge = (frames: number) => {
    begin();
    turn.current.want += frames;
  };

  const btn = 'grid h-11 w-11 place-items-center rounded-xl bg-white/90 text-lg font-semibold text-forest-950 shadow hover:bg-white disabled:opacity-50';
  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        role="slider"
        tabIndex={0}
        aria-label={`${name} in 3D. Drag, or use the arrow keys, to turn it.`}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={0}
        aria-valuetext="Turn all the way round"
        className="h-full w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          e.stopPropagation();
          nudge(e.key === 'ArrowLeft' ? 14 : -14);
        }}
        onPointerDown={(e) => {
          if (!ready) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          turn.current.held = true;
          turn.current.speed = 0;
          turn.current.x = e.clientX;
          begin();
        }}
        onPointerMove={(e) => {
          const t = turn.current;
          if (!t.held) return;
          // one width of the picture is half a turn
          const d = (-(e.clientX - t.x) / e.currentTarget.clientWidth) * (FRAMES / 2);
          t.x = e.clientX;
          t.want += d;
          t.speed = t.speed * 0.6 + d * 0.4;
        }}
        onPointerUp={() => (turn.current.held = false)}
        onPointerCancel={() => (turn.current.held = false)}
        data-testid="spin"
      >
        <video
          ref={video}
          src={src ?? undefined}
          poster={still}
          muted
          loop
          playsInline
          preload="auto"
          draggable={false}
          onLoadedData={() => setReady(true)}
          onError={() => src?.startsWith('blob:') && failed()}
          className="pointer-events-none h-full w-full object-cover transition-transform duration-300 ease-out"
          style={{ transform: `scale(${zoom})` }}
        />
      </div>
      {!ready && <div className="num absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-forest-950/80 px-4 py-2 text-sm text-ivory">Loading the 3D view{pct ? ` ${pct}%` : '…'}</div>}
      <div className="absolute right-2 top-2 flex gap-2 sm:right-3 sm:top-3">
        <button className={btn} disabled={zoom >= 2.2} onClick={() => setZoom((z) => Math.min(2.2, z * 1.25))} aria-label="Zoom in">
          +
        </button>
        <button className={btn} disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z / 1.25))} aria-label="Zoom out">
          −
        </button>
      </div>
    </div>
  );
}
