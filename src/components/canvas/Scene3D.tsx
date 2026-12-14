import { Html, OrbitControls, Sky } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useLayout, useProjectMap } from '../../store/selectors';
import { useEstateStore } from '../../store/useEstateStore';
import type { PlacedUnit, Project, Rect, SiteGeometry } from '../../types';
import { FT_TO_M, formatNum } from '../../utils/format';
import { SpecsCard } from './SpecsCard';
import { Structure } from './structures';
import { Instanced, S, concreteTex, farmTex, grassTex, gravelTex, hashStr, mat, rng, useRepeatedTexture } from './three-utils';

/** Plot (ft, y=0 at entry frontage) → scene (x right, z toward camera). */
function toScene(site: SiteGeometry, x: number, y: number): [number, number] {
  return [(x - site.widthFt / 2) * S, (site.depthFt / 2 - y) * S];
}
function rectCenter(site: SiteGeometry, r: Rect): [number, number] {
  return toScene(site, r.x + r.w / 2, r.y + r.d / 2);
}

/* ───────────── Land, fence, road, utilities ───────────── */
function Site({ site }: { site: SiteGeometry }) {
  const W = site.widthFt * S;
  const D = site.depthFt * S;
  const ext = Math.max(W, D);
  const grass = useRepeatedTexture(grassTex(), W / 4, D / 4);
  const farm = useRepeatedTexture(farmTex(), (ext * 7) / 6, (ext * 7) / 6);
  const [roadX, roadZ] = rectCenter(site, site.road);
  const roadT = useRepeatedTexture(gravelTex(), (site.road.w * S) / 2, Math.max(1, (site.road.d * S) / 2));
  const archW = Math.min(site.road.d * S * 1.6, 2.4) + 0.6;
  const archH = 1.3 + archW * 0.12;

  const fence = useMemo(() => {
    const posts: THREE.Matrix4[] = [];
    const every = 0.9;
    const addLine = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const n = Math.max(1, Math.round(len / every));
      for (let i = 0; i <= n; i++) posts.push(mat(x1 + ((x2 - x1) * i) / n, 0.3, z1 + ((z2 - z1) * i) / n));
    };
    addLine(-W / 2, -D / 2, W / 2, -D / 2);
    addLine(-W / 2, -D / 2, -W / 2, D / 2);
    addLine(W / 2, -D / 2, W / 2, D / 2);
    addLine(-W / 2, D / 2, -archW / 2, D / 2);
    addLine(archW / 2, D / 2, W / 2, D / 2);
    const wires: THREE.Matrix4[] = [];
    [0.18, 0.36, 0.54].forEach((y) => {
      wires.push(mat(0, y, -D / 2, W, 1, 1));
      wires.push(mat(-W / 2, y, 0, 1, 1, D));
      wires.push(mat(W / 2, y, 0, 1, 1, D));
      const seg = W / 2 - archW / 2;
      wires.push(mat(-W / 2 + seg / 2, y, D / 2, seg, 1, 1));
      wires.push(mat(W / 2 - seg / 2, y, D / 2, seg, 1, 1));
    });
    return { posts, wires };
  }, [W, D, archW]);

  const trees = useMemo(() => {
    const r = rng(hashStr(`trees${W}`));
    const trunks: THREE.Matrix4[] = [];
    const crowns: THREE.Matrix4[] = [];
    const n = Math.round((W + D) * 1.1);
    for (let i = 0; i < n; i++) {
      const side = Math.floor(r() * 4);
      const off = 1.2 + r() * Math.max(3, ext * 0.25);
      const t = r() - 0.5;
      let x = 0;
      let z = 0;
      if (side === 0) [x, z] = [t * (W + off * 2), -D / 2 - off];
      else if (side === 1) [x, z] = [W / 2 + off, t * (D + off * 2)];
      else if (side === 2) [x, z] = [-W / 2 - off, t * (D + off * 2)];
      else [x, z] = [t * (W + off * 2), D / 2 + off + 1.5];
      if (side === 3 && Math.abs(x) < archW * 1.5) continue;
      const s = 0.8 + r() * 0.9;
      trunks.push(mat(x, 0.45 * s, z, s, s, s));
      crowns.push(mat(x, 1.15 * s, z, s, s * (0.9 + r() * 0.4), s, r() * 6));
    }
    return { trunks, crowns };
  }, [W, D, ext, archW]);

  // Utility zone dressing, scaled to fit the reserved strip.
  const u = site.utility;
  const [ux, uz] = rectCenter(site, u);
  const uw = u.w * S;
  const ud = u.d * S;
  const tankR = Math.max(0.12, Math.min(0.4, ud * 0.35));
  const panelRows = Math.max(1, Math.min(4, Math.floor(ud / 0.45)));

  return (
    <group>
      {/* surrounding farmland */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} receiveShadow>
        <planeGeometry args={[ext * 7, ext * 7]} />
        <meshStandardMaterial map={farm} roughness={1} />
      </mesh>
      {/* the estate plot */}
      <mesh rotation-x={-Math.PI / 2} position-y={0} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={grass} roughness={1} />
      </mesh>
      {/* internal access road */}
      <mesh position={[roadX, 0.015, roadZ]} receiveShadow>
        <boxGeometry args={[site.road.w * S, 0.03, site.road.d * S]} />
        <meshStandardMaterial map={roadT} roughness={0.95} />
      </mesh>
      {/* approach road outside the gate */}
      <mesh position={[0, 0.0, D / 2 + 1.6]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[archW - 0.4, 3.2]} />
        <meshStandardMaterial map={roadT} roughness={0.95} />
      </mesh>

      {/* fence */}
      <Instanced matrices={fence.posts}>
        <boxGeometry args={[0.06, 0.6, 0.06]} />
        <meshStandardMaterial color="#9C9A92" roughness={0.9} />
      </Instanced>
      <Instanced matrices={fence.wires} castShadow={false}>
        <boxGeometry args={[1, 0.012, 0.012]} />
        <meshStandardMaterial color="#6F7377" metalness={0.8} roughness={0.3} />
      </Instanced>

      {/* entry arch */}
      <group position={[0, 0, D / 2]}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[(s * archW) / 2, archH / 2, 0]} castShadow>
            <boxGeometry args={[0.28, archH, 0.28]} />
            <meshStandardMaterial map={concreteTex()} color="#D9CFBD" roughness={0.8} />
          </mesh>
        ))}
        <mesh position={[0, archH + 0.12, 0]} castShadow>
          <boxGeometry args={[archW + 0.5, 0.3, 0.32]} />
          <meshStandardMaterial color="#062C22" roughness={0.4} />
        </mesh>
        <mesh position={[0, archH + 0.12, 0.165]}>
          <boxGeometry args={[archW * 0.7, 0.14, 0.01]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.85} roughness={0.25} emissive="#5a4710" emissiveIntensity={0.25} />
        </mesh>
        <Html position={[0, archH + 0.52, 0]} center distanceFactor={ext * 0.9} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="whitespace-nowrap rounded-md bg-forest-900/85 px-2 py-0.5 text-[11px] font-semibold tracking-[0.2em] text-gold-400">IGO AGRI ESTATE</div>
        </Html>
      </group>

      {/* utility zone: borewell, tank, solar, utility room */}
      <group position={[ux, 0, uz]}>
        <mesh position={[0, 0.02, 0]} receiveShadow>
          <boxGeometry args={[uw, 0.04, ud]} />
          <meshStandardMaterial map={concreteTex()} color="#CEC8BC" />
        </mesh>
        <group position={[uw / 2 - tankR - 0.15, 0, 0]}>
          {[-1, 1].map((a) =>
            [-1, 1].map((b) => (
              <mesh key={`${a}${b}`} position={[a * tankR * 0.7, 0.35, b * tankR * 0.7]} castShadow>
                <boxGeometry args={[0.04, 0.7, 0.04]} />
                <meshStandardMaterial color="#5C5F63" metalness={0.6} />
              </mesh>
            )),
          )}
          <mesh position={[0, 0.7 + tankR * 0.75, 0]} castShadow>
            <cylinderGeometry args={[tankR, tankR, tankR * 1.5, 24]} />
            <meshStandardMaterial color="#1D1F22" roughness={0.5} />
          </mesh>
        </group>
        <mesh position={[uw / 2 - tankR * 2 - 0.55, 0.16, 0]} castShadow>
          <boxGeometry args={[0.32, 0.32, Math.min(0.32, ud * 0.8)]} />
          <meshStandardMaterial color="#2E6FB5" />
        </mesh>
        <mesh position={[-uw / 2 + Math.min(0.6, uw * 0.12) + 0.1, 0.32, 0]} castShadow>
          <boxGeometry args={[Math.min(1.2, uw * 0.24), 0.64, Math.min(0.9, ud * 0.85)]} />
          <meshStandardMaterial color="#E8E2D4" />
        </mesh>
        {Array.from({ length: panelRows }, (_, i) => (
          <mesh key={i} position={[-uw * 0.05, 0.32, -ud / 2 + (ud / panelRows) * (i + 0.5)]} rotation-x={-0.45} castShadow>
            <boxGeometry args={[uw * 0.36, 0.03, Math.min(0.42, (ud / panelRows) * 0.85)]} />
            <meshStandardMaterial color="#1B2C4A" metalness={0.6} roughness={0.25} />
          </mesh>
        ))}
      </group>

      {/* surrounding trees */}
      <Instanced matrices={trees.trunks}>
        <cylinderGeometry args={[0.06, 0.09, 0.9, 6]} />
        <meshStandardMaterial color="#5E4430" />
      </Instanced>
      <Instanced matrices={trees.crowns}>
        <icosahedronGeometry args={[0.6, 1]} />
        <meshStandardMaterial color="#456F2E" roughness={0.9} flatShading />
      </Instanced>

      {/* boundary dimensions */}
      <Html position={[0, 0.05, D / 2 + 0.55]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
        <div className="num whitespace-nowrap rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold text-forest-900 shadow">
          {formatNum(site.widthFt)} ft · {formatNum(site.widthFt * FT_TO_M)} m
        </div>
      </Html>
      <Html position={[W / 2 + 0.6, 0.05, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
        <div className="num whitespace-nowrap rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold text-forest-900 shadow">
          {formatNum(site.depthFt)} ft · {formatNum(site.depthFt * FT_TO_M)} m
        </div>
      </Html>
    </group>
  );
}

/* ───────────── Placed project structure with grow-in animation ───────────── */
function Outline({ w, d, color, y = 0.03 }: { w: number; d: number; color: string; y?: number }) {
  const t = 0.06;
  return (
    <group position-y={y}>
      {[
        [0, -d / 2, w + t, t],
        [0, d / 2, w + t, t],
        [-w / 2, 0, t, d + t],
        [w / 2, 0, t, d + t],
      ].map(([x, z, a, b], i) => (
        <mesh key={i} position={[x, 0, z]}>
          <boxGeometry args={[a, 0.03, b]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function UnitObject({ unit, project, site, selected, highlighted }: { unit: PlacedUnit; project: Project; site: SiteGeometry; selected: boolean; highlighted: boolean }) {
  const group = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const progress = useRef(0);
  const [hover, setHover] = useState(false);
  const selectUnit = useEstateStore((s) => s.selectUnit);
  const [cx, cz] = rectCenter(site, unit);
  const long = Math.max(unit.w, unit.d) * S;
  const short = Math.min(unit.w, unit.d) * S;
  const rotY = unit.w >= unit.d ? 0 : Math.PI / 2;
  const first = useRef(true);

  useFrame((_, dt) => {
    const g = group.current;
    const i = inner.current;
    if (!g || !i) return;
    if (first.current) {
      g.position.set(cx, 0, cz);
      g.rotation.y = rotY;
      first.current = false;
    }
    const k = Math.min(1, dt * 6);
    g.position.x += (cx - g.position.x) * k;
    g.position.z += (cz - g.position.z) * k;
    g.rotation.y += (rotY - g.rotation.y) * k;
    progress.current += (1 - progress.current) * Math.min(1, dt * 3.2);
    const p = progress.current;
    i.scale.set(0.85 + 0.15 * p, Math.max(0.001, p), 0.85 + 0.15 * p);
    i.position.y = (selected ? 0.08 : 0) * p;
  });

  useEffect(() => {
    document.body.style.cursor = hover ? 'pointer' : '';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hover]);

  return (
    <group
      ref={group}
      onClick={(e) => {
        e.stopPropagation();
        selectUnit(unit.key);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
      }}
      onPointerOut={() => setHover(false)}
    >
      <group ref={inner}>
        <Structure model={project.model} w={long} d={short} accent={project.accent} seed={hashStr(unit.key)} />
      </group>
      {(selected || highlighted || hover) && <Outline w={long + 0.1} d={short + 0.1} color={selected ? '#D4AF37' : highlighted ? '#E0C35A' : '#ffffff'} />}
      {selected && (
        <Html position={[0, 2.1, 0]} center zIndexRange={[30, 10]}>
          <SpecsCard unit={unit} />
        </Html>
      )}
    </group>
  );
}

/* ───────────── Camera framing on plot change ───────────── */
function CameraRig({ site }: { site: SiteGeometry }) {
  const { camera, controls } = useThree() as unknown as { camera: THREE.PerspectiveCamera; controls: { target: THREE.Vector3; update: () => void } | null };
  const goal = useRef<{ pos: THREE.Vector3; t: number } | null>(null);
  const ext = Math.max(site.widthFt, site.depthFt) * S;

  useEffect(() => {
    const dist = ext * 1.05 + 6;
    goal.current = { pos: new THREE.Vector3(dist * 0.62, dist * 0.72, dist * 0.92), t: 0 };
  }, [ext]);

  useFrame((_, dt) => {
    const g = goal.current;
    if (!g) return;
    g.t += dt;
    camera.position.lerp(g.pos, Math.min(1, dt * 3));
    if (controls) {
      controls.target.lerp(new THREE.Vector3(0, 0, 0), Math.min(1, dt * 3));
      controls.update();
    }
    if (g.t > 1.6) goal.current = null;
  });
  return null;
}

function Units() {
  const layout = useLayout();
  const map = useProjectMap();
  const selectedKey = useEstateStore((s) => s.selectedKey);
  const highlight = useEstateStore((s) => s.highlightProjectId);
  return (
    <>
      {layout.placed.map((u) => {
        const p = map.get(u.projectId);
        if (!p) return null;
        return <UnitObject key={u.key} unit={u} project={p} site={layout.site} selected={u.key === selectedKey} highlighted={u.projectId === highlight} />;
      })}
    </>
  );
}

export default function Scene3D() {
  const layout = useLayout();
  const site = layout.site;
  const selectUnit = useEstateStore((s) => s.selectUnit);
  const ext = Math.max(site.widthFt, site.depthFt) * S;
  const plotKey = `${site.widthFt.toFixed(1)}`;
  const dist = ext * 1.05 + 6;

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [dist * 0.62, dist * 0.72, dist * 0.92], fov: 38, near: 0.1, far: 5000 }}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      onPointerMissed={() => selectUnit(null)}
      data-testid="scene-3d"
    >
      <color attach="background" args={['#cfe3ee']} />
      <fog attach="fog" args={['#d8e6ea', ext * 3, ext * 9 + 60]} />
      <Sky distance={4500} sunPosition={[120, 60, 80]} turbidity={5} rayleigh={1.1} mieCoefficient={0.004} mieDirectionalG={0.85} />
      <hemisphereLight args={['#eaf4ff', '#5d6b3c', 0.75]} />
      <ambientLight intensity={0.15} />
      <directionalLight
        key={plotKey}
        position={[ext * 0.7 + 4, ext * 1.1 + 6, ext * 0.5 + 3]}
        intensity={2.1}
        color="#fff4e0"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-ext * 0.75 - 3}
        shadow-camera-right={ext * 0.75 + 3}
        shadow-camera-top={ext * 0.75 + 3}
        shadow-camera-bottom={-ext * 0.75 - 3}
        shadow-camera-far={ext * 4 + 40}
      />
      <Suspense fallback={null}>
        <Site site={site} />
        <Units />
      </Suspense>
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} maxPolarAngle={Math.PI / 2.15} minDistance={3} maxDistance={ext * 3 + 20} target={[0, 0, 0]} />
      <CameraRig site={site} />
    </Canvas>
  );
}
