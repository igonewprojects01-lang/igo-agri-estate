import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Project } from '../../types';
import { Countryside, GroundMaterial, RendererSetup, SceneLighting, Terrain, WindClock, makeHeight, type TerrainSpec } from './realism';
import { Stage3D } from './Stage3D';
import { Structure } from './structures';
import { S, grassTex, hashStr, noiseNormal } from './three-utils';

/** One project unit at its real size, on grass, for turning around. */
export function ProjectStage({ project }: { project: Project }) {
  const w = project.widthFt * S;
  const d = project.depthFt * S;
  const ext = Math.max(w, d);
  const spec = useMemo<TerrainSpec>(() => ({ hw: w / 2 + 1.6, hd: d / 2 + 1.6, size: ext * 10 + 80 }), [w, d, ext]);
  const height = useMemo(() => makeHeight(spec), [spec]);
  const keepOut = useMemo(() => (x: number, z: number) => Math.hypot(x, z) < ext * 1.5 + 5, [ext]);
  const [grass, relief] = useMemo(
    () =>
      [
        { t: grassTex(), every: 3 },
        { t: noiseNormal('grass', 2), every: 1.2 },
      ].map(({ t, every }) => {
        const c = t.clone();
        c.repeat.set((w + 3) / every, (d + 3) / every);
        c.needsUpdate = true;
        return c;
      }),
    [w, d],
  );
  return (
    <>
      <RendererSetup quality="balanced" time="morning" />
      <WindClock />
      <SceneLighting time="morning" ext={ext} quality="balanced" />
      <Suspense fallback={null}>
        <Terrain spec={spec} height={height} />
        <Countryside spec={spec} height={height} density={0.9} keepOut={keepOut} />
        <mesh rotation-x={-Math.PI / 2} position-y={0.006} receiveShadow>
          <planeGeometry args={[w + 3, d + 3]} />
          <GroundMaterial map={grass} normalMap={relief} bump={0.7} />
        </mesh>
        <Structure model={project.model} w={w} d={d} seed={hashStr(project.id)} />
      </Suspense>
    </>
  );
}

export function stageDistance(project: Project) {
  return Math.max(project.widthFt, project.depthFt) * S * 1.24 + 1.75;
}

/** Horizontal drags turn the model; vertical swipes keep scrolling the page on a phone. */
function TouchScroll() {
  const { gl, controls } = useThree();
  useEffect(() => {
    gl.domElement.style.touchAction = 'pan-y';
  }, [gl, controls]);
  return null;
}

export default function ProjectModel3D({ project }: { project: Project }) {
  const dist = stageDistance(project);
  const [zoom, setZoom] = useState(1);
  const [spin, setSpin] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const cam = useRef<THREE.PerspectiveCamera | null>(null);

  const step = (k: number) => {
    const z = Math.min(1.7, Math.max(0.55, zoom * k));
    const c = cam.current;
    if (c) {
      c.zoom = 1 / z;
      c.updateProjectionMatrix();
    }
    setZoom(z);
  };
  const btn = 'grid h-11 w-11 place-items-center rounded-xl bg-white/90 text-lg font-semibold text-forest-950 shadow hover:bg-white';

  return (
    <div className="relative h-full w-full bg-[#BFD3CF]" role="group" aria-label={`3D model of ${project.name}. Drag to turn it.`}>
      <Stage3D
        camera={{ position: [dist * 0.62, dist * 0.52, dist * 0.78], fov: 36, near: 0.1, far: 1500 }}
        onCreated={({ camera }) => {
          cam.current = camera as THREE.PerspectiveCamera;
        }}
        className="cursor-grab active:cursor-grabbing"
      >
        <ProjectStage project={project} />
        <OrbitControls makeDefault enableDamping dampingFactor={0.07} enableZoom={false} enablePan={false} autoRotate={spin} autoRotateSpeed={0.9} minPolarAngle={0.35} maxPolarAngle={Math.PI / 2.15} target={[0, 0.45, 0]} onStart={() => setSpin(false)} />
        <TouchScroll />
      </Stage3D>
      <div className="absolute right-2 top-2 flex gap-2 sm:right-3 sm:top-3">
        <button className={btn} onClick={() => step(0.82)} aria-label="Zoom in">
          +
        </button>
        <button className={btn} onClick={() => step(1.22)} aria-label="Zoom out">
          −
        </button>
      </div>
    </div>
  );
}
