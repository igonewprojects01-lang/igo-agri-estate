import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ModelKey } from '../../types';
import { InstancedX, bushGeo, cactusGeo, crownGeo, goatGeo, trunkGeo, windMaterial } from './realism';
import { Instanced, concreteTex, mat, noiseNormal, rng, soilTex, useRepeatedTexture } from './three-utils';

/**
 * Procedural structures. Each draws inside a footprint of w (X) × d (Z) scene units,
 * centred on the origin at ground level, with its long axis along X.
 */
interface SP {
  w: number;
  d: number;
  accent: string;
  seed: number;
}

function Ground({ w, d, color, tex }: { w: number; d: number; color?: string; tex?: THREE.Texture }) {
  const t = useRepeatedTexture(tex ?? soilTex(), Math.max(1, w / 3), Math.max(1, d / 3));
  const n = useRepeatedTexture(noiseNormal(tex ? 'concrete' : 'soil', 2.6), Math.max(1, w / 1.5), Math.max(1, d / 1.5));
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.012} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial map={t} normalMap={n} normalScale={new THREE.Vector2(0.9, 0.9)} color={color ?? '#ffffff'} roughness={1} />
    </mesh>
  );
}

/** Shared realistic materials for plants (wind-swayed, per-instance colours). */
const PLANT = {
  leaf: windMaterial({ color: '#ffffff', roughness: 0.78 }, { amp: 0.06, hScale: 3, freq: 1.8 }),
  crown: windMaterial({ color: '#ffffff', roughness: 0.82 }, { amp: 0.04, hScale: 1.2, freq: 1.2 }),
  cactus: windMaterial({ color: '#ffffff', roughness: 0.6 }, { amp: 0.015, hScale: 2, freq: 1 }),
  bloom: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 }),
  goat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 }),
  bark: new THREE.MeshStandardMaterial({ color: '#5E4630', roughness: 0.95 }),
};

function jitter(base: string, r: () => number, l = 0.08, h = 0.02) {
  return new THREE.Color(base).offsetHSL((r() - 0.5) * h, (r() - 0.5) * 0.1, (r() - 0.5) * l);
}

function Posts({ w, d, h, every, color = '#8C9196', r = 0.035 }: { w: number; d: number; h: number; every: number; color?: string; r?: number }) {
  const m = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    const nx = Math.max(1, Math.round(w / every));
    const nz = Math.max(1, Math.round(d / every));
    for (let i = 0; i <= nx; i++) {
      const x = -w / 2 + (i * w) / nx;
      out.push(mat(x, h / 2, -d / 2), mat(x, h / 2, d / 2));
    }
    for (let j = 1; j < nz; j++) {
      const z = -d / 2 + (j * d) / nz;
      out.push(mat(-w / 2, h / 2, z), mat(w / 2, h / 2, z));
    }
    return out;
  }, [w, d, h, every]);
  return (
    <Instanced matrices={m}>
      <cylinderGeometry args={[r, r, h, 8]} />
      <meshStandardMaterial color={color} metalness={0.6} roughness={0.4} />
    </Instanced>
  );
}

/** Instances that move every frame. `place` positions the i-th one at time t. */
function Moving({ count, geometry, material, colors, place }: { count: number; geometry: THREE.BufferGeometry; material: THREE.Material; colors?: THREE.Color[]; place: (i: number, t: number, o: THREE.Object3D) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const painted = useRef<THREE.InstancedMesh | null>(null);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    if (colors && painted.current !== m) {
      colors.forEach((c, i) => m.setColorAt(i, c));
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      painted.current = m;
    }
    for (let i = 0; i < count; i++) {
      place(i, clock.elapsedTime, o);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh key={count} ref={ref} args={[geometry, material, count]} castShadow frustumCulled={false} />;
}

const fishGeo = new THREE.SphereGeometry(0.05, 10, 6).scale(2, 0.5, 0.7);
const fishMat = new THREE.MeshStandardMaterial({ color: '#C9D8DC', metalness: 0.5, roughness: 0.3 });
const bubbleGeo = new THREE.SphereGeometry(0.03, 8, 6);
const bubbleMat = new THREE.MeshStandardMaterial({ color: '#F2FBFB', roughness: 0.2, transparent: true, opacity: 0.85 });

/* ───────────── Goat farm: elevated shed + paddock ───────────── */
export function GoatShed({ w, d, seed }: SP) {
  const shedD = d * 0.56;
  const shedZ = -d / 2 + shedD / 2;
  const padD = d - shedD - 0.15;
  const padZ = d / 2 - padD / 2;
  const floorY = 0.45;
  const eave = 1.25;
  const ridge = 1.75;
  const slope = Math.atan2(ridge - eave, shedD / 2);
  const panelLen = shedD / 2 / Math.cos(slope) + 0.12;

  const goats = useMemo(() => {
    const r = rng(seed);
    const coats = ['#F3EFE6', '#EDE6D8', '#8B5A3C', '#2B2522', '#C49A6C', '#F6F2EA', '#5C3B28'];
    const n = Math.max(8, Math.round(w * padD * 2.1));
    const list = Array.from({ length: n }, () => ({ x: (r() - 0.5) * (w - 1.1) + 0.2, z: padZ + (r() - 0.5) * Math.max(0.1, padD - 0.7), s: 0.85 + r() * 0.35, a: r() * 6.28, sp: 0.1 + r() * 0.12, rad: 0.12 + r() * 0.14 }));
    return { list, colors: list.map(() => jitter(coats[Math.floor(r() * coats.length)], r, 0.06)) };
  }, [seed, w, padD, padZ]);

  const slats = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    const n = Math.round(w / 0.9);
    for (let i = 0; i <= n; i++) out.push(mat(-w / 2 + 0.1 + (i * (w - 0.2)) / n, floorY / 2, shedZ, 1, 1, 1));
    return out;
  }, [w, shedZ]);

  return (
    <group>
      <Ground w={w} d={d} color="#C9B79A" />
      {/* plinth */}
      <mesh position={[0, 0.05, shedZ]} castShadow receiveShadow>
        <boxGeometry args={[w, 0.1, shedD]} />
        <meshStandardMaterial map={concreteTex()} color="#d8d2c6" roughness={0.9} />
      </mesh>
      {/* stilts */}
      <Instanced matrices={slats}>
        <boxGeometry args={[0.12, floorY, shedD * 0.9]} />
        <meshStandardMaterial color="#9A9184" roughness={0.9} />
      </Instanced>
      {/* raised slatted floor */}
      <mesh position={[0, floorY, shedZ]} castShadow receiveShadow>
        <boxGeometry args={[w * 0.98, 0.06, shedD * 0.96]} />
        <meshStandardMaterial color="#8B5E3C" roughness={0.85} />
      </mesh>
      {/* half walls with mesh look */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, floorY + 0.28, shedZ + (s * shedD * 0.96) / 2]} castShadow>
          <boxGeometry args={[w * 0.98, 0.5, 0.04]} />
          <meshStandardMaterial color="#E4DCCB" roughness={0.8} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`m${s}`} position={[0, floorY + 0.8, shedZ + (s * shedD * 0.96) / 2]}>
          <boxGeometry args={[w * 0.98, 0.55, 0.01]} />
          <meshStandardMaterial color="#5c6a60" transparent opacity={0.28} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <Posts w={w * 0.98} d={shedD * 0.96} h={eave + 0.02} every={1.2} color="#5E6B70" />
      {/* gable roof */}
      {[-1, 1].map((s) => (
        <mesh key={`r${s}`} position={[0, (eave + ridge) / 2 + 0.02, shedZ + (s * shedD) / 4]} rotation-x={s * slope} castShadow receiveShadow>
          <boxGeometry args={[w * 1.04, 0.04, panelLen]} />
          <meshStandardMaterial color="#A5473A" metalness={0.35} roughness={0.55} />
        </mesh>
      ))}
      <mesh position={[0, ridge + 0.04, shedZ]} castShadow>
        <boxGeometry args={[w * 1.05, 0.06, 0.1]} />
        <meshStandardMaterial color="#7F3329" metalness={0.4} roughness={0.5} />
      </mesh>
      {/* ramp */}
      <mesh position={[w * 0.3, floorY / 2, shedZ + shedD / 2 + 0.25]} rotation-x={-0.7} castShadow>
        <boxGeometry args={[0.5, 0.04, 0.7]} />
        <meshStandardMaterial color="#7A5434" />
      </mesh>
      {/* paddock fence */}
      <group position={[0, 0, padZ]}>
        <Posts w={w - 0.1} d={padD} h={0.45} every={0.7} color="#6E5338" r={0.025} />
        {[0.18, 0.38].map((y) =>
          [-1, 1].map((s) => (
            <mesh key={`${y}${s}`} position={[0, y, (s * padD) / 2]}>
              <boxGeometry args={[w - 0.1, 0.025, 0.02]} />
              <meshStandardMaterial color="#6E5338" />
            </mesh>
          )),
        )}
        {[0.18, 0.38].map((y) =>
          [-1, 1].map((s) => (
            <mesh key={`x${y}${s}`} position={[(s * (w - 0.1)) / 2, y, 0]}>
              <boxGeometry args={[0.02, 0.025, padD]} />
              <meshStandardMaterial color="#6E5338" />
            </mesh>
          )),
        )}
      </group>
      {/* goats */}
      <Moving
        count={goats.list.length}
        colors={goats.colors}
        geometry={goatGeo()}
        material={PLANT.goat}
        place={(i, t, o) => {
          const g = goats.list[i];
          const a = g.a + t * g.sp;
          o.position.set(g.x + Math.cos(a) * g.rad, Math.abs(Math.sin(t * 3.2 + g.a)) * 0.006, g.z + Math.sin(a) * g.rad);
          // face along the walking circle, dipping the head to graze now and then
          o.rotation.set(0, -a - Math.PI / 2, -Math.max(0, Math.sin(t * 0.7 + g.a * 3)) * 0.16);
          o.scale.setScalar(g.s);
        }}
      />
      {/* feed store */}
      <mesh position={[-w / 2 + 0.45, 0.35, padZ]} castShadow>
        <boxGeometry args={[0.7, 0.7, 0.6]} />
        <meshStandardMaterial color="#D8CDB4" />
      </mesh>
    </group>
  );
}

/* ───────────── Polyhouse: gutter-connected multi-span ───────────── */
const bloomGeo = new THREE.IcosahedronGeometry(0.028, 1);

export function Polyhouse({ w, d, accent, seed }: SP) {
  const spans = Math.max(1, Math.round(d / 2.6));
  const sw = d / spans;
  const gutter = 1.35;
  const crown = 0.65;

  const profile = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-sw / 2, 0);
    s.lineTo(-sw / 2, gutter);
    s.quadraticCurveTo(0, gutter + crown * 2, sw / 2, gutter);
    s.lineTo(sw / 2, 0);
    s.lineTo(sw / 2 - 0.01, 0);
    s.lineTo(sw / 2 - 0.01, gutter);
    s.quadraticCurveTo(0, gutter + crown * 2 - 0.02, -sw / 2 + 0.01, gutter);
    s.lineTo(-sw / 2 + 0.01, 0);
    return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 18 });
  }, [sw, w]);

  const hoops = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    const n = Math.max(2, Math.round(w / 1.1));
    for (let k = 0; k < spans; k++) for (let i = 0; i <= n; i++) out.push(mat(-w / 2 + (i * w) / n, 0, -d / 2 + sw * (k + 0.5)));
    return out;
  }, [w, d, sw, spans]);

  const hoopGeo = useMemo(() => {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, gutter, -sw / 2), new THREE.Vector3(0, gutter + crown * 2, 0), new THREE.Vector3(0, gutter, sw / 2));
    return new THREE.TubeGeometry(curve, 14, 0.018, 5, false);
  }, [sw]);

  const beds = useMemo(() => {
    const r = rng(seed);
    const out: THREE.Matrix4[] = [];
    const plants: THREE.Matrix4[] = [];
    const plantCol: THREE.Color[] = [];
    const flowers: THREE.Matrix4[] = [];
    const flowerCol: THREE.Color[] = [];
    const n = Math.max(2, Math.floor(d / 0.45));
    const k = Math.max(3, Math.floor((w * 0.88) / 0.16));
    for (let i = 0; i < n; i++) {
      const z = -d / 2 + 0.3 + (i * (d - 0.6)) / Math.max(1, n - 1);
      out.push(mat(0, 0.06, z, 1, 1, 1));
      for (let j = 0; j < k; j++) {
        const x = -w * 0.44 + (j * w * 0.88) / (k - 1) + (r() - 0.5) * 0.04;
        const s = 0.16 + r() * 0.06;
        plants.push(mat(x, 0.11, z + (r() - 0.5) * 0.08, s, s * (0.9 + r() * 0.4), s, r() * 6));
        plantCol.push(jitter('#3F7A33', r, 0.1));
        if (r() > 0.25) {
          flowers.push(mat(x + (r() - 0.5) * 0.05, 0.26 + r() * 0.05, z + (r() - 0.5) * 0.08, 1, 1, 1));
          flowerCol.push(jitter(accent, r, 0.12, 0.03));
        }
      }
    }
    return { out, plants, plantCol, flowers, flowerCol };
  }, [d, w, seed, accent]);

  return (
    <group>
      <Ground w={w} d={d} color="#B8A58A" />
      <Instanced matrices={beds.out}>
        <boxGeometry args={[w * 0.9, 0.12, 0.26]} />
        <meshStandardMaterial color="#6B4E36" roughness={1} />
      </Instanced>
      <InstancedX matrices={beds.plants} colors={beds.plantCol} geometry={bushGeo()} material={PLANT.leaf} />
      <InstancedX matrices={beds.flowers} colors={beds.flowerCol} geometry={bloomGeo} material={PLANT.bloom} castShadow={false} />
      {Array.from({ length: spans }, (_, k) => (
        <mesh key={k} geometry={profile} position={[-w / 2, 0, -d / 2 + sw * (k + 0.5)]} rotation-y={Math.PI / 2}>
          <meshPhysicalMaterial color="#F7FBFC" transparent opacity={0.26} roughness={0.08} clearcoat={1} clearcoatRoughness={0.1} envMapIntensity={1.6} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
      <Instanced matrices={hoops} castShadow={false}>
        <primitive object={hoopGeo} attach="geometry" />
        <meshStandardMaterial color="#C9CED2" metalness={0.7} roughness={0.35} />
      </Instanced>
      <Posts w={w} d={d} h={gutter} every={1.3} color="#B9BFC4" r={0.03} />
      {Array.from({ length: spans + 1 }, (_, k) => (
        <mesh key={`g${k}`} position={[0, gutter, -d / 2 + k * sw]}>
          <boxGeometry args={[w, 0.06, 0.08]} />
          <meshStandardMaterial color="#B9BFC4" metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

/* ───────────── Hydroponics: three-tier NFT racks in a net house ───────────── */
export function Hydroponics({ w, d, accent }: SP) {
  const H = 1.2;
  const racks = useMemo(() => {
    const pipes: THREE.Matrix4[] = [];
    const greens: THREE.Matrix4[] = [];
    const legs: THREE.Matrix4[] = [];
    const rows = Math.max(2, Math.floor(d / 0.55));
    for (let i = 0; i < rows; i++) {
      const z = -d / 2 + 0.35 + (i * (d - 0.7)) / Math.max(1, rows - 1);
      [0.3, 0.6, 0.9].forEach((y, t) => {
        pipes.push(mat(0, y, z + (t - 1) * 0.06, 1, 1, 1, 0, 0, Math.PI / 2));
        greens.push(mat(0, y + 0.06, z + (t - 1) * 0.06));
      });
      const n = Math.max(2, Math.round(w / 1.2));
      for (let k = 0; k <= n; k++) legs.push(mat(-w * 0.44 + (k * w * 0.88) / n, 0.5, z));
    }
    return { pipes, greens, legs };
  }, [w, d]);

  return (
    <group>
      <Ground w={w} d={d} color="#CFC6B5" />
      <Instanced matrices={racks.legs}>
        <boxGeometry args={[0.03, 1, 0.22]} />
        <meshStandardMaterial color="#9DA3A8" metalness={0.6} />
      </Instanced>
      <Instanced matrices={racks.pipes}>
        <cylinderGeometry args={[0.035, 0.035, w * 0.88, 8]} />
        <meshStandardMaterial color="#F5F5F2" roughness={0.4} />
      </Instanced>
      <Instanced matrices={racks.greens} castShadow={false}>
        <boxGeometry args={[w * 0.86, 0.05, 0.08]} />
        <meshStandardMaterial color={accent} roughness={0.85} />
      </Instanced>
      <Posts w={w} d={d} h={H} every={1.4} color="#7D858B" r={0.03} />
      <mesh position={[0, H + 0.02, 0]}>
        <boxGeometry args={[w, 0.02, d]} />
        <meshStandardMaterial color="#1F4D33" transparent opacity={0.45} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, H / 2, (s * d) / 2]}>
          <boxGeometry args={[w, H, 0.01]} />
          <meshStandardMaterial color="#E9F1EA" transparent opacity={0.18} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/* ───────────── Biofloc / RAS: circular tanks under a shade roof ───────────── */
export function Biofloc({ w, d }: SP) {
  // Two 23 m³ tanks per unit, as in the seabass ROI document
  const R = Math.min(w / 4, d / 2) * 0.82;
  const tanks = useMemo(() => [-w * 0.24, w * 0.24], [w]);
  const n = 16;
  return (
    <group>
      <Ground w={w} d={d} tex={concreteTex()} color="#E3DED4" />
      {tanks.map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position-y={0.24} castShadow receiveShadow>
            <cylinderGeometry args={[R, R, 0.48, 40, 1, true]} />
            <meshStandardMaterial color="#2B6F9E" roughness={0.5} side={THREE.DoubleSide} />
          </mesh>
          <mesh position-y={0.48} rotation-x={Math.PI / 2}>
            <torusGeometry args={[R, 0.03, 8, 40]} />
            <meshStandardMaterial color="#E8EEF0" roughness={0.4} />
          </mesh>
          <mesh position-y={0.38} rotation-x={-Math.PI / 2} receiveShadow>
            <circleGeometry args={[R * 0.98, 40]} />
            <meshPhysicalMaterial color="#2F93A3" roughness={0.05} clearcoat={1} clearcoatRoughness={0.03} envMapIntensity={1.7} />
          </mesh>
          <mesh position={[0, 0.62, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.6, 8]} />
            <meshStandardMaterial color="#F4F4F0" />
          </mesh>
        </group>
      ))}
      <Moving
        count={n}
        geometry={fishGeo}
        material={fishMat}
        place={(i, t, o) => {
          const side = i % 2;
          const a = (i / n) * Math.PI * 4 + t * (0.35 + (i % 3) * 0.06) * (side ? -1 : 1);
          const r = R * (0.45 + ((i * 7) % 5) * 0.09);
          o.position.set(tanks[side] + Math.cos(a) * r, 0.385 + Math.sin(t * 1.4 + i) * 0.012, Math.sin(a) * r);
          o.rotation.set(0, -a + (side ? Math.PI / 2 : -Math.PI / 2) + Math.sin(t * 5 + i) * 0.15, 0);
          o.scale.setScalar(1);
        }}
      />
      <Moving
        count={24}
        geometry={bubbleGeo}
        material={bubbleMat}
        place={(i, t, o) => {
          const k = (t * 0.8 + i * 0.37) % 1;
          const a = i * 2.4;
          o.position.set(tanks[i % 2] + Math.cos(a) * R * 0.2 * (0.3 + k), 0.38 + k * 0.05, Math.sin(a) * R * 0.2 * (0.3 + k));
          o.rotation.set(0, 0, 0);
          o.scale.setScalar(0.4 + (1 - k) * 0.9);
        }}
      />
      <Posts w={w} d={d} h={1.3} every={2} color="#7D858B" />
      <mesh position={[0, 1.32, 0]}>
        <boxGeometry args={[w, 0.02, d]} />
        <meshStandardMaterial color="#2E6A4C" transparent opacity={0.26} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

/* ───────────── Mud crab: glass-walled room with vertical box racks ───────────── */
export function CrabHouse({ w, d, accent }: SP) {
  const H = 0.95;
  const boxes = useMemo(() => {
    const blue: THREE.Matrix4[] = [];
    const lit: THREE.Matrix4[] = [];
    for (let x = 0; x < 6; x++)
      for (let z = 0; z < 2; z++)
        for (let y = 0; y < 4; y++) (((x + y * 2 + z) % 4 ? blue : lit) as THREE.Matrix4[]).push(mat(-w * 0.36 + (x * w * 0.62) / 5, 0.2 + y * 0.18, (z - 0.5) * d * 0.44));
    return { blue, lit };
  }, [w, d]);
  return (
    <group>
      <mesh position-y={0.04} receiveShadow castShadow>
        <boxGeometry args={[w, 0.08, d]} />
        <meshStandardMaterial map={concreteTex()} color="#E3DED4" />
      </mesh>
      <Instanced matrices={boxes.blue}>
        <boxGeometry args={[w * 0.105, 0.14, d * 0.26]} />
        <meshStandardMaterial color="#3E93A3" roughness={0.35} />
      </Instanced>
      <Instanced matrices={boxes.lit}>
        <boxGeometry args={[w * 0.105, 0.14, d * 0.26]} />
        <meshStandardMaterial color={accent} roughness={0.5} />
      </Instanced>
      <mesh position={[w * 0.4, 0.33, 0]} castShadow>
        <cylinderGeometry args={[0.13, 0.13, 0.5, 20]} />
        <meshStandardMaterial color="#2B6F9E" roughness={0.4} />
      </mesh>
      <mesh position-y={H / 2 + 0.08}>
        <boxGeometry args={[w * 0.98, H, d * 0.96]} />
        <meshPhysicalMaterial color="#DDF3F1" transparent opacity={0.2} roughness={0.05} clearcoat={1} envMapIntensity={1.8} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Posts w={w * 0.98} d={d * 0.96} h={H + 0.08} every={0.65} color="#F1F3F1" r={0.018} />
      <mesh position-y={H + 0.1} castShadow>
        <boxGeometry args={[w * 1.04, 0.04, d * 1.06]} />
        <meshStandardMaterial color="#4F6B47" metalness={0.3} roughness={0.5} />
      </mesh>
    </group>
  );
}

/* ───────────── Indoor climate room (mushroom / microgreens) ───────────── */
export function ClimateRoom({ w, d, accent }: SP) {
  const H = Math.min(1.1, 0.55 + Math.min(w, d) * 0.25);
  const seams = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    const n = Math.max(2, Math.round(w / 0.4));
    for (let i = 1; i < n; i++) {
      const x = -w / 2 + (i * w) / n;
      out.push(mat(x, H / 2 + 0.08, d / 2 + 0.005), mat(x, H / 2 + 0.08, -d / 2 - 0.005));
    }
    return out;
  }, [w, d, H]);
  return (
    <group>
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[w + 0.12, 0.08, d + 0.12]} />
        <meshStandardMaterial map={concreteTex()} color="#d6d1c6" />
      </mesh>
      <mesh position={[0, H / 2 + 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, H, d]} />
        <meshStandardMaterial color="#F2EFE7" roughness={0.55} />
      </mesh>
      <Instanced matrices={seams} castShadow={false}>
        <boxGeometry args={[0.01, H * 0.98, 0.01]} />
        <meshStandardMaterial color="#C9C4B8" />
      </Instanced>
      <mesh position={[0, H + 0.12, 0]} castShadow>
        <boxGeometry args={[w + 0.06, 0.06, d + 0.06]} />
        <meshStandardMaterial color="#DCD8CE" metalness={0.3} roughness={0.5} />
      </mesh>
      <mesh position={[w * 0.3, 0.08 + 0.32, d / 2 + 0.01]}>
        <boxGeometry args={[Math.min(0.35, w * 0.25), 0.64, 0.02]} />
        <meshStandardMaterial color="#5A6670" metalness={0.4} />
      </mesh>
      <mesh position={[-w * 0.15, H * 0.82, d / 2 + 0.012]}>
        <boxGeometry args={[Math.min(1.2, w * 0.5), 0.12, 0.01]} />
        <meshStandardMaterial color={accent === '#E9DFC8' ? '#0A3D2F' : accent} emissive={accent === '#E9DFC8' ? '#000' : accent} emissiveIntensity={0.15} />
      </mesh>
      {[-1, 1].map((s) =>
        w > 1.5 ? (
          <mesh key={s} position={[s * w * 0.25, 0.24, -d / 2 - 0.16]} castShadow>
            <boxGeometry args={[0.32, 0.26, 0.14]} />
            <meshStandardMaterial color="#C7CCD0" metalness={0.3} />
          </mesh>
        ) : null,
      )}
    </group>
  );
}

/* ───────────── Dragon fruit orchard: RCC poles with cactus crowns ───────────── */
export function Orchard({ w, d, accent, seed }: SP) {
  const parts = useMemo(() => {
    const r = rng(seed);
    const poles: THREE.Matrix4[] = [];
    const crowns: THREE.Matrix4[] = [];
    const crownCol: THREE.Color[] = [];
    const fruit: THREE.Matrix4[] = [];
    const drips: THREE.Matrix4[] = [];
    const sp = 0.8;
    const nx = Math.max(1, Math.floor((w - 0.3) / sp));
    const nz = Math.max(1, Math.floor((d - 0.3) / sp));
    for (let j = 0; j <= nz; j++) {
      const z = -d / 2 + 0.15 + (j * (d - 0.3)) / nz;
      drips.push(mat(0, 0.02, z));
      for (let i = 0; i <= nx; i++) {
        const x = -w / 2 + 0.15 + (i * (w - 0.3)) / nx;
        poles.push(mat(x, 0.3, z));
        const s = 0.9 + r() * 0.3;
        crowns.push(mat(x, 0.6, z, s, s * (0.9 + r() * 0.3), s, r() * 6));
        crownCol.push(jitter('#4E7D3A', r, 0.08));
        for (let f = 0; f < 3; f++) if (r() > 0.45) fruit.push(mat(x + (r() - 0.5) * 0.36, 0.5 + r() * 0.08, z + (r() - 0.5) * 0.36, 1, 1.25, 1, r() * 6));
      }
    }
    return { poles, crowns, crownCol, fruit, drips };
  }, [w, d, seed]);
  return (
    <group>
      <Ground w={w} d={d} color="#A88E70" />
      <Instanced matrices={parts.drips} castShadow={false}>
        <boxGeometry args={[w - 0.2, 0.015, 0.025]} />
        <meshStandardMaterial color="#1E1E1E" />
      </Instanced>
      <Instanced matrices={parts.poles}>
        <boxGeometry args={[0.07, 0.6, 0.07]} />
        <meshStandardMaterial color="#B9B4AA" roughness={0.9} />
      </Instanced>
      <InstancedX matrices={parts.crowns} colors={parts.crownCol} geometry={cactusGeo()} material={PLANT.cactus} />
      <Instanced matrices={parts.fruit} castShadow={false}>
        <sphereGeometry args={[0.04, 10, 8]} />
        <meshPhysicalMaterial color={accent === '#C2185B' ? '#D81B60' : '#D6246E'} roughness={0.35} clearcoat={0.6} />
      </Instanced>
    </group>
  );
}

/* ───────────── Tree orchard (fig, guava, papaya, moringa) ───────────── */
export function Trees({ w, d, accent, seed }: SP) {
  const parts = useMemo(() => {
    const r = rng(seed);
    const trunks: THREE.Matrix4[] = [];
    const crowns: THREE.Matrix4[] = [];
    const cols: THREE.Color[] = [];
    const sp = 0.9;
    const nx = Math.max(1, Math.floor((w - 0.4) / sp));
    const nz = Math.max(1, Math.floor((d - 0.4) / sp));
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const x = -w / 2 + 0.2 + (i * (w - 0.4)) / nx + (r() - 0.5) * 0.06;
        const z = -d / 2 + 0.2 + (j * (d - 0.4)) / nz + (r() - 0.5) * 0.06;
        const s = 0.38 + r() * 0.16;
        trunks.push(mat(x, 0, z, s, s * 1.1, s, r() * 6));
        crowns.push(mat(x, 0.62 * s * 1.1 + 0.08, z, s * 0.85, s * (0.75 + r() * 0.2), s * 0.85, r() * 6));
        cols.push(jitter(accent, r, 0.1));
      }
    return { trunks, crowns, cols };
  }, [w, d, seed, accent]);
  return (
    <group>
      <Ground w={w} d={d} color="#B49C7C" />
      <InstancedX matrices={parts.trunks} geometry={trunkGeo()} material={PLANT.bark} />
      <InstancedX matrices={parts.crowns} colors={parts.cols} geometry={crownGeo(1)} material={PLANT.crown} />
    </group>
  );
}

/* ───────────── Field crops on mulched drip beds ───────────── */
export function Field({ w, d, accent, seed }: SP) {
  const parts = useMemo(() => {
    const r = rng(seed);
    const beds: THREE.Matrix4[] = [];
    const plants: THREE.Matrix4[] = [];
    const cols: THREE.Color[] = [];
    const fruit: THREE.Matrix4[] = [];
    const fruitCol: THREE.Color[] = [];
    const n = Math.max(2, Math.floor(d / 0.42));
    for (let j = 0; j < n; j++) {
      const z = -d / 2 + 0.21 + (j * (d - 0.42)) / Math.max(1, n - 1);
      beds.push(mat(0, 0.04, z));
      const k = Math.max(2, Math.floor(w / 0.18));
      for (let i = 0; i < k; i++) {
        const x = -w / 2 + 0.2 + (i * (w - 0.4)) / (k - 1) + (r() - 0.5) * 0.03;
        const s = 0.12 + r() * 0.07;
        plants.push(mat(x, 0.075, z + (r() - 0.5) * 0.05, s, s * (0.8 + r() * 0.5), s, r() * 6));
        cols.push(jitter('#4C8233', r, 0.12, 0.04));
        if (r() > 0.7) {
          fruit.push(mat(x + (r() - 0.5) * 0.06, 0.12 + r() * 0.05, z + (r() - 0.5) * 0.06, 1, 1, 1));
          fruitCol.push(jitter(accent, r, 0.1, 0.03));
        }
      }
    }
    return { beds, plants, cols, fruit, fruitCol };
  }, [w, d, seed, accent]);
  return (
    <group>
      <Ground w={w} d={d} />
      <Instanced matrices={parts.beds}>
        <boxGeometry args={[w - 0.2, 0.08, 0.26]} />
        <meshPhysicalMaterial color="#1E1F1E" roughness={0.32} clearcoat={0.5} envMapIntensity={1.2} />
      </Instanced>
      <InstancedX matrices={parts.plants} colors={parts.cols} geometry={bushGeo()} material={PLANT.leaf} />
      <InstancedX matrices={parts.fruit} colors={parts.fruitCol} geometry={bloomGeo} material={PLANT.bloom} castShadow={false} />
    </group>
  );
}

export function Structure({ model, ...p }: SP & { model: ModelKey }) {
  switch (model) {
    case 'goat':
      return <GoatShed {...p} />;
    case 'crab':
      return <CrabHouse {...p} />;
    case 'polyhouse':
      return <Polyhouse {...p} />;
    case 'hydroponics':
      return <Hydroponics {...p} />;
    case 'biofloc':
      return <Biofloc {...p} />;
    case 'mushroom':
      return <ClimateRoom {...p} />;
    case 'orchard':
      return <Orchard {...p} />;
    case 'trees':
      return <Trees {...p} />;
    case 'field':
      return <Field {...p} />;
  }
}
