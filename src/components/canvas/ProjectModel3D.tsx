import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Project } from '../../types';
import { Countryside, RendererSetup, SceneLighting, Terrain, WindClock, makeHeight, type TerrainSpec } from './realism';
import { Structure } from './structures';
import { S, grassTex, hashStr } from './three-utils';

/** One project unit at its real size, on grass, for turning around. */
export function ProjectStage({ project }: { project: Project }) {
  const w = project.widthFt * S;
  const d = project.depthFt * S;
  const ext = Math.max(w, d);
  const spec = useMemo<TerrainSpec>(() => ({ hw: w / 2 + 1.6, hd: d / 2 + 1.6, size: ext * 10 + 80 }), [w, d, ext]);
  const height = useMemo(() => makeHeight(spec), [spec]);
  const grass = useMemo(() => {
    const t = grassTex().clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set((w + 3) / 3, (d + 3) / 3);
    t.needsUpdate = true;
    return t;
  }, [w, d]);
  return (
    <>
      <RendererSetup quality="balanced" time="morning" />
      <WindClock />
      <SceneLighting time="morning" ext={ext} quality="balanced" />
      <Suspense fallback={null}>
        <Terrain spec={spec} height={height} />
        <Countryside spec={spec} height={height} density={0.9} keepOut={(x, z) => Math.hypot(x, z) < ext * 1.5 + 5} />
        <mesh rotation-x={-Math.PI / 2} position-y={0.006} receiveShadow>
          <planeGeometry args={[w + 3, d + 3]} />
          <meshStandardMaterial map={grass} roughness={0.95} />
        </mesh>
        <Structure model={project.model} w={w} d={d} accent={project.accent} seed={hashStr(project.id)} />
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
      <Canvas
        shadows="soft"
        dpr={[1, 1.6]}
        camera={{ position: [dist * 0.62, dist * 0.52, dist * 0.78], fov: 36, near: 0.05, far: 6000 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ camera }) => {
          cam.current = camera as THREE.PerspectiveCamera;
        }}
        className="cursor-grab active:cursor-grabbing"
      >
        <ProjectStage project={project} />
        <OrbitControls makeDefault enableDamping dampingFactor={0.07} enableZoom={false} enablePan={false} autoRotate={spin} autoRotateSpeed={0.9} minPolarAngle={0.35} maxPolarAngle={Math.PI / 2.15} target={[0, 0.45, 0]} onStart={() => setSpin(false)} />
        <TouchScroll />
      </Canvas>
      <div className="absolute right-3 top-3 flex gap-2">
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
