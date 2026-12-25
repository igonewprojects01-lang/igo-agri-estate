import { Html, OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ESTATE_BOREWELL, ESTATE_ENTRY, ESTATE_ROADS } from '../../data/estatePlan';
import { useProjectMap } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import { ESTATE_EXT, EXT_X, EXT_Z, estateToScene, useEstatePlacements, type TourShot } from './estateGeometry';
import { Bake } from './Bake';
import { PlotSite } from './PlotSite';
import { AnimalStep, Stock } from './structures';
import { Stage3D, useQuality } from './Stage3D';
import { Countryside, GroundMaterial, RendererSetup, SceneLighting, Terrain, WindClock, makeHeight, type TerrainSpec } from './realism';
import { concreteTex, gravelTex, noiseNormal } from './three-utils';

function shape(poly: [number, number][]) {
  const s = new THREE.Shape();
  poly.forEach(([x, y], i) => {
    const [sx, sz] = estateToScene(x, y);
    if (i === 0) s.moveTo(sx, -sz);
    else s.lineTo(sx, -sz);
  });
  s.closePath();
  return s;
}

function Roads() {
  const geo = useMemo(() => {
    const g = new THREE.ShapeGeometry(ESTATE_ROADS.map(shape), 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const map = useMemo(() => {
    const t = gravelTex().clone();
    t.repeat.set(0.6, 0.6);
    t.needsUpdate = true;
    return t;
  }, []);
  const n = useMemo(() => {
    const t = noiseNormal('road', 2).clone();
    t.repeat.set(0.8, 0.8);
    t.needsUpdate = true;
    return t;
  }, []);
  return (
    <mesh geometry={geo} position-y={0.01} receiveShadow>
      <GroundMaterial map={map} normalMap={n} bump={1} color="#8E877A" />
    </mesh>
  );
}

/** Gold lettering on the green beam of the entrance arch. */
let signCache: THREE.CanvasTexture | null = null;
function signTex() {
  if (signCache) return signCache;
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2F472A';
  g.fillRect(0, 0, 1280, 128);
  g.strokeStyle = '#C9A46A';
  g.lineWidth = 5;
  g.strokeRect(9, 9, 1262, 110);
  g.fillStyle = '#F0D9A4';
  g.font = '700 76px "Playfair Display", Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('IGO  AGRI  ESTATE', 640, 68, 1180);
  signCache = new THREE.CanvasTexture(c);
  signCache.colorSpace = THREE.SRGBColorSpace;
  signCache.anisotropy = 8;
  return signCache;
}

function EntryArch({ label }: { label: boolean }) {
  const [x, z] = estateToScene(...ESTATE_ENTRY.at);
  const w = 2.6;
  const h = 1.6;
  return (
    <group position={[x, 0, z]}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * w) / 2, h / 2, 0]} castShadow>
          <boxGeometry args={[0.32, h, 0.32]} />
          <meshStandardMaterial map={concreteTex()} color="#E3D9C6" roughness={0.7} />
        </mesh>
      ))}
      <mesh position={[0, h + 0.16, 0]} castShadow>
        <boxGeometry args={[w + 0.7, 0.34, 0.36]} />
        <meshStandardMaterial color="#3A5234" roughness={0.4} />
      </mesh>
      {[0, Math.PI].map((r) => (
        <mesh key={r} rotation-y={r} position={[0, h + 0.16, r ? -0.185 : 0.185]}>
          <planeGeometry args={[w + 0.6, 0.32]} />
          <meshStandardMaterial map={signTex()} roughness={0.5} />
        </mesh>
      ))}
      {label && (
        <Html position={[0, h + 0.62, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="whitespace-nowrap rounded-md bg-forest-900/90 px-2 py-0.5 text-xs font-semibold tracking-[0.12em] text-gold-300 shadow">IGO AGRI ESTATE</div>
        </Html>
      )}
    </group>
  );
}

function Borewell() {
  const [x, z] = estateToScene(...ESTATE_BOREWELL);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <boxGeometry args={[0.5, 0.5, 0.45]} />
        <meshStandardMaterial map={concreteTex()} color="#E6DFD2" />
      </mesh>
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[0.6, 0.06, 0.55]} />
        <meshStandardMaterial color="#8A3B2E" roughness={0.6} />
      </mesh>
      <mesh position={[0.35, 0.08, 0.2]}>
        <cylinderGeometry args={[0.05, 0.05, 0.16, 12]} />
        <meshStandardMaterial color="#2E6FB5" metalness={0.4} />
      </mesh>
    </group>
  );
}

/* ───────────── plots with labels and click-to-plan ───────────── */
function Plots({ interactive, labels }: { interactive: boolean; labels: boolean }) {
  const placements = useEstatePlacements();
  const map = useProjectMap();
  const plotId = useEstateStore((s) => s.plotId);
  const setPlot = useEstateStore((s) => s.setPlot);
  const setView = useEstateStore((s) => s.setView);
  const [hover, setHover] = useState<string | null>(null);
  return (
    <>
      {placements.map(({ plot, layout, pos, rotY }) => {
        const units = layout.placed.length;
        return (
          <group
            key={plot.id}
            position={[pos[0], 0, pos[1]]}
            rotation-y={rotY}
            onClick={
              interactive
                ? (e) => {
                    e.stopPropagation();
                    setPlot(plot.id);
                  }
                : undefined
            }
            onDoubleClick={
              interactive
                ? (e) => {
                    e.stopPropagation();
                    setPlot(plot.id);
                    setView('3d');
                  }
                : undefined
            }
            onPointerOver={interactive ? (e) => (e.stopPropagation(), setHover(plot.id)) : undefined}
            onPointerOut={interactive ? () => setHover(null) : undefined}
          >
            <PlotSite site={layout.site} placed={layout.placed} projects={map} interactive={false} labels={false} grassPerUnit={48} highlight={plot.id === plotId ? '#E3C98F' : hover === plot.id ? '#ffffff' : null} />
            {labels && (
              <Html position={[0, 2.4, 0]} center zIndexRange={[6, 0]} style={{ pointerEvents: 'none' }}>
                <div className={`whitespace-nowrap rounded-xl border px-2.5 py-1 text-center shadow-lg ${plot.id === plotId ? 'border-[#E3C98F] bg-[#2A3526]' : 'border-white/40 bg-[#2A3526]/85'}`}>
                  <div className="font-display text-[13px] font-bold leading-none text-[#E8D3A8]">Plot {plot.number}</div>
                  <div className="num mt-0.5 text-[10px] leading-none text-white/80">
                    {units ? `${units} unit${units > 1 ? 's' : ''}` : `${plot.cents} cents`}
                  </div>
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </>
  );
}

/* ───────────── cinematic camera for the presentation ───────────── */
function TourRig({ shot }: { shot: TourShot }) {
  const { camera } = useThree();
  const look = useRef(new THREE.Vector3(...shot.target));
  const t0 = useRef<{ shot: TourShot; start: number } | null>(null);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame((state, dt) => {
    if (!t0.current || t0.current.shot !== shot || state.clock.elapsedTime < t0.current.start) t0.current = { shot, start: state.clock.elapsedTime };
    const el = state.clock.elapsedTime - t0.current.start;
    const yaw = THREE.MathUtils.degToRad(shot.yaw + el * (shot.drift ?? 2.2));
    const pitch = THREE.MathUtils.degToRad(shot.pitch);
    tmp.set(shot.target[0] + Math.cos(pitch) * Math.sin(yaw) * shot.distance, shot.target[1] + Math.sin(pitch) * shot.distance, shot.target[2] + Math.cos(pitch) * Math.cos(yaw) * shot.distance);
    // ease in over the first ~3 s of a shot, then follow the slow orbit
    const k = Math.min(1, dt * (el < 3.2 ? 1.15 : 3));
    camera.position.lerp(tmp, k);
    look.current.lerp(new THREE.Vector3(...shot.target), k);
    camera.lookAt(look.current);
  });
  return null;
}

const FOV = 34;
const VIEW_DIR = new THREE.Vector3(0.1, 0.72, 0.6).normalize();
/** Camera distance that shows all seven plots in a canvas of this shape. */
function estateDistance(aspect: number) {
  const t = 2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  return Math.max((EXT_Z * 1.05) / t, (EXT_X * 1.12) / (t * aspect));
}

/** Keeps the whole estate in frame when the window changes, until the visitor moves the camera. */
function FitEstate() {
  const { camera, size, controls } = useThree() as unknown as { camera: THREE.PerspectiveCamera; size: { width: number; height: number }; controls: { update: () => void; addEventListener: (e: string, f: () => void) => void; removeEventListener: (e: string, f: () => void) => void } | null };
  const moved = useRef(false);
  useEffect(() => {
    if (!controls) return;
    const start = () => {
      moved.current = true;
    };
    controls.addEventListener('start', start);
    return () => controls.removeEventListener('start', start);
  }, [controls]);
  useEffect(() => {
    if (moved.current || !size.height) return;
    camera.position.copy(VIEW_DIR).multiplyScalar(estateDistance(size.width / size.height));
    camera.lookAt(0, 0, 0);
    controls?.update();
  }, [camera, controls, size.width, size.height]);
  return null;
}

export default function Estate3D({ shot, labels = true }: { shot?: TourShot; labels?: boolean }) {
  const time = useEstateStore((s) => s.timeOfDay);
  const projects = useEstateStore((s) => s.projects);
  const quality = useQuality();
  const ext = ESTATE_EXT;
  const spec = useMemo<TerrainSpec>(() => ({ hw: EXT_X / 2 + 2.5, hd: EXT_Z / 2 + 2.5, size: ext * 7 + 120 }), [ext]);
  const height = useMemo(() => makeHeight(spec), [spec]);
  const dist = ext * 0.95;
  return (
    <Stage3D testId="estate-3d" snapshot={!shot} aoRadius={0.7} vignette={shot ? 0.62 : 0.5} camera={{ position: [dist * 0.1, dist * 0.72, dist * 0.6], fov: FOV, near: 0.5, far: 3000 }}>
      <RendererSetup quality={quality} time={time} />
      <WindClock />
      <SceneLighting time={time} ext={ext * 0.62} quality={quality} />
      <Suspense fallback={null}>
        <Terrain spec={spec} height={height} />
        <Countryside spec={spec} height={height} density={1.4} />
        <Roads />
        <EntryArch label={labels} />
        <Bake id="borewell">
          <Borewell />
        </Bake>
        <AnimalStep.Provider value={shot ? 0 : 0.12}>
          <Plots interactive={!shot} labels={labels} />
        </AnimalStep.Provider>
        {!shot && <Stock projects={projects} />}
      </Suspense>
      {!shot && <FitEstate />}
      {shot ? <TourRig shot={shot} /> : <OrbitControls makeDefault enableDamping dampingFactor={0.08} maxPolarAngle={Math.PI / 2.15} minDistance={4} maxDistance={ext * 2.6} />}
    </Stage3D>
  );
}
