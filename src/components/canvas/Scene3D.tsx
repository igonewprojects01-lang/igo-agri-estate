import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { pointInPoly } from '../../engine/packing';
import { useLayout, useProjectMap } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { SiteGeometry } from '../../types';
import { PlotSite } from './PlotSite';
import { Countryside, PostFX, RendererSetup, SceneLighting, Terrain, WindClock, makeHeight, type TerrainSpec } from './realism';
import { S } from './three-utils';

/* ───────────── Camera framing on plot change ───────────── */
function CameraRig({ site }: { site: SiteGeometry }) {
  const { camera, controls } = useThree() as unknown as { camera: THREE.PerspectiveCamera; controls: { target: THREE.Vector3; update: () => void } | null };
  const goal = useRef<{ pos: THREE.Vector3; t: number } | null>(null);
  const ext = Math.max(site.widthFt, site.depthFt) * S;

  useEffect(() => {
    const dist = ext * 1.0 + 6;
    goal.current = { pos: new THREE.Vector3(dist * 0.55, dist * 0.62, dist * 0.95), t: 0 };
  }, [ext, site]);

  useFrame((_, dt) => {
    const g = goal.current;
    if (!g) return;
    g.t += dt;
    camera.position.lerp(g.pos, Math.min(1, dt * 2.6));
    if (controls) {
      controls.target.lerp(new THREE.Vector3(0, 0, 0), Math.min(1, dt * 3));
      controls.update();
    }
    if (g.t > 1.8) goal.current = null;
  });
  return null;
}

export default function Scene3D() {
  const layout = useLayout();
  const site = layout.site;
  const map = useProjectMap();
  const selectUnit = useEstateStore((s) => s.selectUnit);
  const time = useEstateStore((s) => s.timeOfDay);
  const quality = useEstateStore((s) => s.quality);
  const ext = Math.max(site.widthFt, site.depthFt) * S;
  const dist = ext * 1.0 + 6;

  const spec = useMemo<TerrainSpec>(() => ({ hw: (site.widthFt * S) / 2 + 1.5, hd: (site.depthFt * S) / 2 + 1.5, size: ext * 10 + 80 }), [site, ext]);
  const height = useMemo(() => makeHeight(spec), [spec]);
  const keepOut = useMemo(
    () => (x: number, z: number) => pointInPoly(x / S + site.widthFt / 2, site.depthFt / 2 - z / S, site.polygon) || (Math.abs(x) < spec.hw + 1.5 && Math.abs(z) < spec.hd + 1.5),
    [site, spec],
  );

  return (
    <Canvas
      shadows="soft"
      dpr={[1, quality === 'cinematic' ? 2 : 1.5]}
      camera={{ position: [dist * 0.55, dist * 0.62, dist * 0.95], fov: 36, near: 0.1, far: 9000 }}
      gl={{ antialias: quality !== 'cinematic', preserveDrawingBuffer: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => selectUnit(null)}
      data-testid="scene-3d"
    >
      <RendererSetup quality={quality} time={time} />
      <WindClock />
      <SceneLighting time={time} ext={ext} quality={quality} />
      <Suspense fallback={null}>
        <Terrain spec={spec} height={height} />
        <Countryside spec={spec} height={height} density={0.9} keepOut={keepOut} />
        <PlotSite site={site} placed={layout.placed} projects={map} />
      </Suspense>
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} maxPolarAngle={Math.PI / 2.12} minDistance={2} maxDistance={ext * 3 + 30} target={[0, 0, 0]} />
      <CameraRig site={site} />
      <PostFX quality={quality} aoRadius={0.5} />
    </Canvas>
  );
}
