import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { pointInPoly } from '../../engine/packing';
import { useEstateStore } from '../../store/useEstateStore';
import type { PlacedUnit, Project, SiteGeometry } from '../../types';
import { FT_TO_M, formatNum } from '../../utils/format';
import { Bake } from './Bake';
import { Grass, GroundMaterial } from './realism';
import { SpecsCard } from './SpecsCard';
import { Structure } from './structures';
import { Instanced, S, concreteTex, gravelTex, grassTex, SHADOWS, hashStr, mat, noPick, noiseNormal } from './three-utils';

/**
 * One estate plot drawn on its exact surveyed boundary, centred on the origin.
 * Plan coordinates (ft, y = 0 on the road frontage) → scene: x right, z toward the road.
 */
export const planToScene = (site: SiteGeometry, x: number, y: number): [number, number] => [(x - site.widthFt / 2) * S, (site.depthFt / 2 - y) * S];

function shapeOf(site: SiteGeometry, poly: [number, number][]) {
  const s = new THREE.Shape();
  poly.forEach(([x, y], i) => {
    const px = (x - site.widthFt / 2) * S;
    const py = (y - site.depthFt / 2) * S; // shape y = -scene z
    if (i === 0) s.moveTo(px, py);
    else s.lineTo(px, py);
  });
  s.closePath();
  return s;
}

function useTiled(tex: THREE.Texture, every: number) {
  return useMemo(() => {
    const t = tex.clone();
    t.repeat.set(1 / every, 1 / every);
    t.needsUpdate = true;
    return t;
  }, [tex, every]);
}

/* ───────────── boundary fence with a gate gap on the frontage ───────────── */
function Fence({ site }: { site: SiteGeometry }) {
  const gateHalf = 8; // ft
  const data = useMemo(() => {
    const segs: [[number, number], [number, number]][] = [];
    for (const e of site.edges) {
      if (e.front && Math.abs(e.a[1] - site.gate[1]) < 0.5 && Math.min(e.a[0], e.b[0]) < site.gate[0] && Math.max(e.a[0], e.b[0]) > site.gate[0]) {
        const dir = e.b[0] > e.a[0] ? 1 : -1;
        segs.push([e.a, [site.gate[0] - dir * gateHalf, e.a[1]]]);
        segs.push([[site.gate[0] + dir * gateHalf, e.b[1]], e.b]);
      } else segs.push([e.a, e.b]);
    }
    const posts: THREE.Matrix4[] = [];
    const wires: THREE.Matrix4[] = [];
    const corners: THREE.Matrix4[] = [];
    for (const [a, b] of segs) {
      const [ax, az] = planToScene(site, a[0], a[1]);
      const [bx, bz] = planToScene(site, b[0], b[1]);
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      const n = Math.max(1, Math.round(len / 0.8));
      for (let i = 0; i <= n; i++) posts.push(mat(ax + ((bx - ax) * i) / n, 0.22, az + ((bz - az) * i) / n));
      const ang = -Math.atan2(bz - az, bx - ax);
      [0.12, 0.25, 0.38].forEach((y) => wires.push(mat((ax + bx) / 2, y, (az + bz) / 2, len, 1, 1, ang)));
    }
    for (const [x, y] of site.polygon) {
      const [sx, sz] = planToScene(site, x, y);
      corners.push(mat(sx, 0.28, sz));
    }
    return { posts, wires, corners };
  }, [site]);
  return (
    <group>
      <Instanced matrices={data.posts}>
        <boxGeometry args={[0.05, 0.44, 0.05]} />
        <meshStandardMaterial map={concreteTex()} color="#CFC9BC" roughness={0.9} />
      </Instanced>
      <Instanced matrices={data.wires} castShadow={false}>
        <boxGeometry args={[1, 0.008, 0.008]} />
        <meshStandardMaterial color="#7A7F84" metalness={0.85} roughness={0.35} />
      </Instanced>
      {/* surveyed corner stones */}
      <Instanced matrices={data.corners}>
        <boxGeometry args={[0.11, 0.56, 0.11]} />
        <meshStandardMaterial color="#F1EEE6" roughness={0.7} />
      </Instanced>
    </group>
  );
}

/* ───────────── gate arch on the road frontage ───────────── */
function Gate({ site }: { site: SiteGeometry }) {
  const front = site.edges.filter((e) => e.front).sort((p, q) => q.lengthFt - p.lengthFt)[0];
  const [gx, gz] = planToScene(site, site.gate[0], site.gate[1]);
  const ang = front ? -Math.atan2(-(front.b[1] - front.a[1]), front.b[0] - front.a[0]) : 0;
  const w = 1.6;
  const h = 1.05;
  return (
    <group position={[gx, 0, gz]} rotation-y={ang}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * w) / 2, h / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.2, h, 0.2]} />
          <meshStandardMaterial map={concreteTex()} color="#E0D6C3" roughness={0.75} />
        </mesh>
      ))}
      <mesh position={[0, h + 0.1, 0]} castShadow>
        <boxGeometry args={[w + 0.42, 0.22, 0.26]} />
        <meshStandardMaterial color="#3A5234" roughness={0.45} />
      </mesh>
      <mesh position={[0, h + 0.1, 0.135]}>
        <boxGeometry args={[w * 0.72, 0.1, 0.01]} />
        <meshStandardMaterial color="#C9A46A" metalness={0.9} roughness={0.22} emissive="#5b4414" emissiveIntensity={0.25} />
      </mesh>
      {/* swing gates, half open */}
      {[-1, 1].map((s) => (
        <mesh key={`g${s}`} position={[s * (w / 2 - 0.38), 0.3, 0.32]} rotation-y={s * 0.9}>
          <boxGeometry args={[0.72, 0.5, 0.02]} />
          <meshStandardMaterial color="#3B3F3C" metalness={0.7} roughness={0.4} transparent opacity={0.85} />
        </mesh>
      ))}
    </group>
  );
}

/* ───────────── utility pad: borewell, overhead tank, solar, pump room ───────────── */
function Utility({ site }: { site: SiteGeometry }) {
  const u = site.utility;
  const [ux, uz] = planToScene(site, u.x + u.w / 2, u.y + u.d / 2);
  const uw = u.w * S;
  const ud = u.d * S;
  const tankR = Math.max(0.12, Math.min(0.32, ud * 0.3));
  const rows = Math.max(1, Math.min(3, Math.floor(ud / 0.45)));
  return (
    <group position={[ux, 0, uz]}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[uw, 0.04, ud]} />
        <meshStandardMaterial map={concreteTex()} color="#CEC8BC" />
      </mesh>
      <group position={[uw / 2 - tankR - 0.15, 0, 0]}>
        {[-1, 1].map((a) =>
          [-1, 1].map((b) => (
            <mesh key={`${a}${b}`} position={[a * tankR * 0.7, 0.4, b * tankR * 0.7]} castShadow>
              <boxGeometry args={[0.035, 0.8, 0.035]} />
              <meshStandardMaterial color="#5C5F63" metalness={0.7} roughness={0.4} />
            </mesh>
          )),
        )}
        <mesh position={[0, 0.8 + tankR * 0.75, 0]} castShadow>
          <cylinderGeometry args={[tankR, tankR, tankR * 1.5, 28]} />
          <meshStandardMaterial color="#1D1F22" roughness={0.45} />
        </mesh>
      </group>
      <mesh position={[uw / 2 - tankR * 2 - 0.5, 0.16, 0]} castShadow>
        <boxGeometry args={[0.3, 0.3, Math.min(0.3, ud * 0.8)]} />
        <meshStandardMaterial color="#2E6FB5" roughness={0.5} />
      </mesh>
      {Array.from({ length: rows }, (_, i) => (
        <group key={i} position={[-uw * 0.12, 0, -ud / 2 + (ud / rows) * (i + 0.5)]}>
          <mesh position={[0, 0.3, 0]} rotation-x={-0.42} castShadow>
            <boxGeometry args={[uw * 0.42, 0.025, Math.min(0.42, (ud / rows) * 0.8)]} />
            <meshPhysicalMaterial color="#14223D" metalness={0.5} roughness={0.12} clearcoat={1} envMapIntensity={1.6} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ───────────── a placed project with grow-in animation ───────────── */
function Outline({ w, d, color }: { w: number; d: number; color: string }) {
  const t = 0.05;
  return (
    <group position-y={0.03}>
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

const UnitObject = memo(function UnitObject({ unit, project, site, selected, highlighted, interactive = true }: { unit: PlacedUnit; project: Project; site: SiteGeometry; selected: boolean; highlighted: boolean; interactive?: boolean }) {
  const group = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const progress = useRef(0);
  const [hover, setHover] = useState(false);
  const selectUnit = useEstateStore((s) => s.selectUnit);
  const [cx, cz] = planToScene(site, unit.x + unit.w / 2, unit.y + unit.d / 2);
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
    if (p < 0.995 || Math.abs(cx - g.position.x) + Math.abs(cz - g.position.z) > 0.01) SHADOWS.busyUntil = performance.now() + 200;
    i.scale.set(0.85 + 0.15 * p, Math.max(0.001, p), 0.85 + 0.15 * p);
    i.position.y = (selected ? 0.08 : 0) * p;
  });

  useEffect(() => {
    if (!interactive) return;
    document.body.style.cursor = hover ? 'pointer' : '';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hover, interactive]);

  return (
    <group
      ref={group}
      onClick={
        interactive
          ? (e) => {
              e.stopPropagation();
              selectUnit(unit.key);
            }
          : undefined
      }
      onPointerOver={
        interactive
          ? (e) => {
              e.stopPropagation();
              setHover(true);
            }
          : undefined
      }
      onPointerOut={interactive ? () => setHover(false) : undefined}
    >
      <group ref={inner} raycast={noPick}>
        <Structure model={project.model} w={long} d={short} seed={hashStr(unit.key)} />
      </group>
      {interactive && (
        <mesh visible={false} position-y={0.7}>
          <boxGeometry args={[long, 1.4, short]} />
        </mesh>
      )}
      {interactive && (selected || highlighted || hover) && <Outline w={long + 0.1} d={short + 0.1} color={selected ? '#C9A46A' : highlighted ? '#E8D3A8' : '#ffffff'} />}
      {interactive && selected && (
        <Html position={[0, 2.1, 0]} center zIndexRange={[30, 10]}>
          <SpecsCard unit={unit} />
        </Html>
      )}
    </group>
  );
});

/* ───────────── the whole plot ───────────── */
export const PlotSite = memo(function PlotSite({
  site,
  placed,
  projects,
  interactive = true,
  labels = true,
  grassPerUnit = 170,
  highlight,
}: {
  site: SiteGeometry;
  placed: PlacedUnit[];
  projects: Map<string, Project>;
  interactive?: boolean;
  labels?: boolean;
  grassPerUnit?: number;
  /** tint the boundary (selected plot in the estate view) */
  highlight?: string | null;
}) {
  const selectedKey = useEstateStore((s) => s.selectedKey);
  const highlightProject = useEstateStore((s) => s.highlightProjectId);
  const ground = useMemo(() => {
    const g = new THREE.ShapeGeometry(shapeOf(site, site.polygon), 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [site]);
  const strip = useMemo(() => {
    const g = new THREE.ShapeGeometry(shapeOf(site, site.infraPolygon), 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [site]);
  const outline = useMemo(() => {
    const pts = site.polygon.map(([x, y]) => {
      const [sx, sz] = planToScene(site, x, y);
      return new THREE.Vector3(sx, 0.02, sz);
    });
    pts.push(pts[0].clone());
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [site]);
  // ShapeGeometry UVs are in scene units → tile textures in world space
  const grass = useTiled(grassTex(), 3);
  const grassN = useTiled(noiseNormal('grass', 2), 1.2);
  const gravel = useTiled(gravelTex(), 1.2);
  const gravelN = useTiled(noiseNormal('gravel', 3.2), 0.8);

  const inside = useMemo(
    () => (sx: number, sz: number) => {
      const x = sx / S + site.widthFt / 2;
      const y = site.depthFt / 2 - sz / S;
      return pointInPoly(x, y, site.polygon) && !pointInPoly(x, y, site.infraPolygon);
    },
    [site],
  );
  /** Ground taken by the units, where no grass grows */
  const built = useMemo(() => {
    const pad = 1.2;
    return (sx: number, sz: number) => {
      const x = sx / S + site.widthFt / 2;
      const y = site.depthFt / 2 - sz / S;
      return placed.some((u) => x > u.x - pad && x < u.x + u.w + pad && y > u.y - pad && y < u.y + u.d + pad);
    };
  }, [site, placed]);
  const bounds = useMemo<[number, number, number, number]>(() => [(-site.widthFt / 2) * S, (-site.depthFt / 2) * S, (site.widthFt / 2) * S, (site.depthFt / 2) * S], [site]);
  const grassCount = Math.min(40000, Math.round(site.totalSqft * S * S * grassPerUnit));

  return (
    <group>
      <mesh geometry={ground} position-y={0.004} receiveShadow>
        <GroundMaterial map={grass} normalMap={grassN} bump={0.7} />
      </mesh>
      <mesh geometry={strip} position-y={0.012} receiveShadow>
        <GroundMaterial map={gravel} normalMap={gravelN} bump={1} />
      </mesh>
      {highlight && (
        <lineLoop geometry={outline}>
          <lineBasicMaterial color={highlight} linewidth={2} toneMapped={false} />
        </lineLoop>
      )}
      <group raycast={noPick}>
        {grassPerUnit > 0 && <Grass inside={inside} clear={built} bounds={bounds} count={grassCount} seed={`g${site.totalSqft.toFixed(0)}`} />}
        <Bake id={`site-${site.polygon.map((v) => v.map(Math.round).join()).join()}`}>
          <Fence site={site} />
          <Gate site={site} />
          <Utility site={site} />
        </Bake>
      </group>
      {placed.map((u) => {
        const p = projects.get(u.projectId);
        if (!p) return null;
        return <UnitObject key={u.key} unit={u} project={p} site={site} selected={interactive && u.key === selectedKey} highlighted={interactive && u.projectId === highlightProject} interactive={interactive} />;
      })}
      {labels &&
        site.edges.map((e, i) => {
          if (e.lengthFt < 15) return null;
          const [x, z] = planToScene(site, (e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2);
          return (
            <Html key={i} position={[x, 0.08, z]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
              <div className="num whitespace-nowrap rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold text-forest-900 shadow">
                {formatNum(e.lengthFt)} ft · {(e.lengthFt * FT_TO_M).toFixed(2)} m
              </div>
            </Html>
          );
        })}
    </group>
  );
});
