import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { M_TO_FT } from '../../data/estatePlan';
import { useProjectMap } from '../../store/selectors';
import { Paused, useEstateStore } from '../../store/useEstateStore';
import type { PlacedUnit, Project, SiteGeometry } from '../../types';
import { setSnapshot } from '../../utils/snapshot';
import { EXT_X, EXT_Z, SCENE_PER_FT, estateToScene, useEstatePlacements, type TourShot } from './estateGeometry';
import { SpecsCard } from './SpecsCard';

/**
 * IGO's own photorealistic estate (public/live), running live inside the planner.
 * It gets the visitor's units, placed exactly as on the plan. If a host does not allow
 * the page inside this one, the built-in 3D view (`fallback`) is shown instead.
 */

/** The live page's metres: x east, z south, with z = 0 on the north edge of the main road */
const Z0 = 21.82;
const M = M_TO_FT * SCENE_PER_FT;
const [OX, OZ] = estateToScene(0, 0);
const sceneToLive = (x: number, z: number) => ({ x: (x - OX) / M, z: Z0 + (z - OZ) / M });

const HOURS = { morning: 8.3, noon: 12.2, golden: 16.9 } as const;
const DETAIL = { auto: 'auto', cinematic: 'high', balanced: 'fast' } as const;

let blocked = false;

function liveUnit(unit: PlacedUnit, project: Project, site: SiteGeometry, id: string) {
  const f = site.frame!;
  const lx = (unit.x + unit.w / 2 + f.shift[0]) / M_TO_FT;
  const ly = (unit.y + unit.d / 2 + f.shift[1]) / M_TO_FT;
  const x = f.origin[0] + lx * f.ux[0] + ly * f.uy[0];
  const y = f.origin[1] + lx * f.ux[1] + ly * f.uy[1];
  const rot = (Math.atan2(f.ux[1], f.ux[0]) * 180) / Math.PI + (unit.w >= unit.d ? 0 : 90);
  const base = { id, name: project.name, x, z: Z0 - y, unit: '', main: false };
  if (project.model !== 'goat') return { ...base, type: project.model === 'crab' ? 'crabUnit' : 'seabassUnit', rot, p: {} };
  const long = Math.max(unit.w, unit.d) / M_TO_FT;
  const short = Math.min(unit.w, unit.d) / M_TO_FT;
  return { ...base, type: 'goatShed', rot: rot + 90, p: { w: short, d: long, floor: 1.52, ramp: false, goats: true } };
}

export function LiveEstate({ focus, shot, labels = true, fallback, testId }: { focus: 'estate' | 'plot'; shot?: TourShot; labels?: boolean; fallback: ReactNode; testId?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const hold = useContext(Paused);
  const placements = useEstatePlacements();
  const projects = useProjectMap();
  const plotId = useEstateStore((s) => s.plotId);
  const time = useEstateStore((s) => s.timeOfDay);
  const quality = useEstateStore((s) => s.quality);
  const selectedKey = useEstateStore((s) => s.selectedKey);
  const [state, setState] = useState<'asking' | 'loading' | 'ready' | 'failed'>(blocked ? 'failed' : 'asking');

  const message = useMemo(() => {
    const objects = placements.flatMap(({ plot, layout }) =>
      layout.placed.flatMap((u) => {
        const p = projects.get(u.projectId);
        return p ? [liveUnit(u, p, layout.site, `${plot.id}|${u.key}`)] : [];
      }),
    );
    const names = Object.fromEntries(placements.map(({ plot, layout }) => [plot.number, layout.placed.length ? `${layout.placed.length} unit${layout.placed.length > 1 ? 's' : ''}` : `${plot.cents} cents`]));
    const here = placements.find((p) => p.plot.id === plotId);
    let view = { x: 48, z: -20, w: EXT_X / M, d: EXT_Z / M, dx: 0.35, dz: 0.94, up: 0.6, near: 0 };
    if (focus === 'plot' && here) {
      const { widthFt, depthFt, frame: f } = here.layout.site;
      // seen from the road, looking into the plot
      const [fx, fz] = f ? [-f.uy[0], f.uy[1]] : [0, 1];
      view = { ...sceneToLive(...here.pos), w: widthFt / M_TO_FT, d: depthFt / M_TO_FT, dx: fx * 0.9 - fz * 0.44, dz: fz * 0.9 + fx * 0.44, up: 0.5, near: 10 };
    }
    return {
      igo: 'set',
      objects,
      labels: labels && focus === 'estate' ? names : null,
      time: HOURS[time],
      quality: DETAIL[quality],
      view: shot ? null : view,
      shot: shot ? { ...sceneToLive(shot.target[0], shot.target[2]), dist: shot.distance / M, pitch: Math.max(18, shot.pitch - 8), yaw: shot.yaw, drift: shot.drift ?? 2.2 } : null,
      hold,
    };
  }, [placements, projects, plotId, time, quality, focus, shot, labels, hold]);

  const latest = useRef(message);
  latest.current = message;
  useEffect(() => {
    if (state === 'loading' || state === 'ready') frame.current?.contentWindow?.postMessage(message, location.origin);
  }, [message, state]);

  useEffect(() => {
    if (blocked) return;
    const giveUp = setTimeout(() => {
      blocked = true;
      setState('failed');
    }, 9000);
    const hear = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== location.origin) return;
      const s = useEstateStore.getState();
      if (e.data?.igo === 'hello') {
        clearTimeout(giveUp);
        setState('loading');
      } else if (e.data?.igo === 'ready') {
        setState('ready');
        frame.current?.contentWindow?.postMessage(latest.current, location.origin);
      } else if (e.data?.igo === 'click') {
        const [plot, key] = String(e.data.unit ?? '').split('|');
        const id = plot || (e.data.plot ? `plot${e.data.plot}` : '');
        if (id && id !== s.plotId) s.setPlot(id);
        s.selectUnit(key ?? null);
      }
    };
    window.addEventListener('message', hear);
    return () => {
      clearTimeout(giveUp);
      window.removeEventListener('message', hear);
    };
  }, []);

  // the proposal PDF takes its picture from this view
  useEffect(() => {
    if (hold || shot || state !== 'ready') return;
    setSnapshot(() => {
      const w = frame.current!.contentWindow as unknown as { __estate: { renderFrame: () => void; renderer: { domElement: HTMLCanvasElement } } };
      w.__estate.renderFrame();
      return w.__estate.renderer.domElement.toDataURL('image/jpeg', 0.85);
    });
    return () => setSnapshot(null);
  }, [hold, shot, state]);

  if (state === 'failed') return <>{fallback}</>;
  const picked = selectedKey && !shot ? placements.find((p) => p.plot.id === plotId)?.layout.placed.find((u) => u.key === selectedKey) : null;
  return (
    <div className="absolute inset-0 bg-forest-950" data-testid={testId} data-live={state}>
      <iframe ref={frame} src={`${import.meta.env.BASE_URL}live/index.html?embed=1`} title="Photorealistic 3D of the IGO Agri Estate" className={`h-full w-full border-0 ${shot ? 'pointer-events-none' : ''}`} />
      {state !== 'ready' && (
        <div className="absolute inset-0">
          <img src={`${import.meta.env.BASE_URL}media/estate.jpg`} alt="" className="h-full w-full object-cover" />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-forest-950/85 px-4 py-2.5 text-center text-sm text-ivory">Loading the realistic 3D…</div>
        </div>
      )}
      {picked && (
        <div className="absolute bottom-3 left-3 z-10">
          <SpecsCard unit={picked} />
        </div>
      )}
    </div>
  );
}
