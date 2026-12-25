import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
const fishMat = new THREE.MeshStandardMaterial({ color: '#5E7480', metalness: 0.45, roughness: 0.35 });
const bubbleGeo = new THREE.SphereGeometry(0.03, 8, 6);
const bubbleMat = new THREE.MeshStandardMaterial({ color: '#F2FBFB', roughness: 0.2, transparent: true, opacity: 0.85 });

/* ───────────── Goat farm: elevated shed + paddock ───────────── */
export function GoatShed({ w, d, seed }: SP) {
  const shedD = d * 0.6;
  const shedZ = -d / 2 + shedD / 2;
  const padD = d - shedD - 0.1;
  const padZ = d / 2 - padD / 2;
  const deck = 0.42;
  const eave = 1.3;
  const ridge = 1.85;
  const half = shedD / 2 + 0.16;
  const slope = Math.atan2(ridge - eave, half);
  const panel = half / Math.cos(slope);
  const STEEL = '#2F3A40';

  const herd = useMemo(() => {
    const r = rng(seed);
    const coats = ['#F3EFE6', '#EDE6D8', '#8B5A3C', '#2B2522', '#C49A6C', '#F6F2EA', '#5C3B28'];
    const make = (n: number, z0: number, span: number, y: number, rows: boolean) =>
      Array.from({ length: n }, (_, i) => ({ x: (r() - 0.5) * (w - 0.8), z: rows ? z0 + (i % 2 ? 1 : -1) * (0.3 + r() * (span / 2 - 0.5)) : z0 + (r() - 0.5) * Math.max(0.1, span - 0.5), y, s: 0.95 + r() * 0.35, a: r() * 6.28, sp: 0.08 + r() * 0.12, rad: 0.08 + r() * 0.1 }));
    const list = [...make(Math.max(10, Math.round(w * 2.6)), shedZ, shedD, deck + 0.02, true), ...make(Math.max(8, Math.round(w * padD * 1.9)), padZ, padD, 0.01, false)];
    return { list, colors: list.map(() => jitter(coats[Math.floor(r() * coats.length)], r, 0.06)) };
  }, [seed, w, padD, padZ, shedZ, shedD]);

  const parts = useMemo(() => {
    const slats: THREE.Matrix4[] = [];
    const stilts: THREE.Matrix4[] = [];
    const feet: THREE.Matrix4[] = [];
    const cols: THREE.Matrix4[] = [];
    const rafters: THREE.Matrix4[] = [];
    const nS = Math.round((w - 0.1) / 0.07);
    for (let i = 0; i <= nS; i++) slats.push(mat(-w / 2 + 0.05 + (i * (w - 0.1)) / nS, deck, shedZ));
    const bays = Math.max(3, Math.round(w / 1.1));
    for (let i = 0; i <= bays; i++) {
      const x = -w / 2 + 0.06 + (i * (w - 0.12)) / bays;
      for (const z of [-0.47, -0.16, 0.16, 0.47]) {
        stilts.push(mat(x, deck / 2, shedZ + z * shedD));
        feet.push(mat(x, 0.04, shedZ + z * shedD));
      }
      for (const z of [-0.5, 0.5]) cols.push(mat(x, eave / 2, shedZ + z * shedD));
      for (const q of [-1, 1]) rafters.push(mat(x, (eave + ridge) / 2 - 0.05, shedZ + (q * half) / 2, 1, 1, 1, 0, q * slope));
      rafters.push(mat(x, eave - 0.02, shedZ, 1, 1, (shedD / panel) * 1));
    }
    return { slats, stilts, feet, cols, rafters };
  }, [w, shedZ, shedD, half, slope, panel]);

  const rail = (y: number, z: number, key: string, color = STEEL) => (
    <mesh key={key} position={[0, y, z]}>
      <boxGeometry args={[w - 0.08, 0.018, 0.018]} />
      <meshStandardMaterial color={color} metalness={0.5} roughness={0.45} />
    </mesh>
  );

  return (
    <group>
      <Ground w={w} d={d} color="#C9A77E" />
      <Instanced matrices={parts.feet}>
        <boxGeometry args={[0.14, 0.08, 0.14]} />
        <meshStandardMaterial map={concreteTex()} color="#CFCAC0" roughness={0.9} />
      </Instanced>
      <Instanced matrices={parts.stilts}>
        <boxGeometry args={[0.045, deck, 0.045]} />
        <meshStandardMaterial color={STEEL} metalness={0.5} roughness={0.45} />
      </Instanced>
      {/* raised slatted deck */}
      <mesh position={[0, deck - 0.03, shedZ]} castShadow receiveShadow>
        <boxGeometry args={[w - 0.06, 0.025, shedD]} />
        <meshStandardMaterial color="#1F4A40" roughness={0.8} />
      </mesh>
      <Instanced matrices={parts.slats}>
        <boxGeometry args={[0.048, 0.025, shedD]} />
        <meshStandardMaterial color="#2F7A66" roughness={0.6} />
      </Instanced>
      <Instanced matrices={parts.cols}>
        <boxGeometry args={[0.05, eave, 0.05]} />
        <meshStandardMaterial color={STEEL} metalness={0.55} roughness={0.4} />
      </Instanced>
      <Instanced matrices={parts.rafters}>
        <boxGeometry args={[0.035, 0.04, panel]} />
        <meshStandardMaterial color="#3C4A57" metalness={0.55} roughness={0.4} />
      </Instanced>
      {/* mesh sides and the feeding passage down the middle */}
      {[-0.5, 0.5].map((z) => (
        <mesh key={z} position={[0, deck + 0.21, shedZ + z * shedD]}>
          <planeGeometry args={[w - 0.08, 0.4]} />
          <meshStandardMaterial color="#25323A" transparent opacity={0.24} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
      {[-0.5, -0.07, 0.07, 0.5].flatMap((z) => [0.14, 0.27, 0.41].map((y) => rail(deck + y, shedZ + z * shedD, `${z}${y}`)))}
      {[-1, 1].map((q) => (
        <mesh key={`t${q}`} position={[0, deck + 0.07, shedZ + q * shedD * 0.1]} castShadow>
          <boxGeometry args={[w - 0.3, 0.07, 0.1]} />
          <meshStandardMaterial color="#C9B48A" roughness={0.9} />
        </mesh>
      ))}
      {/* red profiled roof with skylight strips */}
      {[-1, 1].map((q) => (
        <group key={`r${q}`} position={[0, (eave + ridge) / 2, shedZ + (q * half) / 2]} rotation-x={q * slope}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[w + 0.24, 0.025, panel + 0.03]} />
            <meshStandardMaterial color="#A83240" metalness={0.3} roughness={0.5} />
          </mesh>
          {[-0.22, 0.22].map((x) => (
            <mesh key={x} position={[x * w, 0.016, 0]}>
              <boxGeometry args={[w * 0.075, 0.012, panel * 0.8]} />
              <meshPhysicalMaterial color="#F2E9DC" roughness={0.25} clearcoat={0.6} />
            </mesh>
          ))}
          <Instanced matrices={Array.from({ length: Math.round((w + 0.2) / 0.16) }, (_, i) => mat(-(w + 0.16) / 2 + i * 0.16, 0.016, 0))} castShadow={false}>
            <boxGeometry args={[0.018, 0.012, panel + 0.03]} />
            <meshStandardMaterial color="#8E2834" metalness={0.3} roughness={0.5} />
          </Instanced>
        </group>
      ))}
      <mesh position={[0, ridge + 0.02, shedZ]} castShadow>
        <boxGeometry args={[w + 0.26, 0.03, 0.14]} />
        <meshStandardMaterial color="#8E2834" metalness={0.4} roughness={0.5} />
      </mesh>
      {/* ramp down to the yard */}
      <mesh position={[w * 0.3, deck / 2, shedZ + shedD / 2 + 0.3]} rotation-x={0.6} castShadow>
        <boxGeometry args={[0.55, 0.03, 0.76]} />
        <meshStandardMaterial color="#7A5434" />
      </mesh>
      {/* yard fence and water trough */}
      <group position={[0, 0, padZ]}>
        <Posts w={w - 0.1} d={padD} h={0.42} every={0.7} color="#6E5338" r={0.022} />
        {[0.16, 0.35].map((y) => (
          <group key={y}>
            <mesh position={[0, y, padD / 2]}>
              <boxGeometry args={[w - 0.1, 0.022, 0.018]} />
              <meshStandardMaterial color="#6E5338" />
            </mesh>
            {[-1, 1].map((q) => (
              <mesh key={q} position={[(q * (w - 0.1)) / 2, y, 0]}>
                <boxGeometry args={[0.018, 0.022, padD]} />
                <meshStandardMaterial color="#6E5338" />
              </mesh>
            ))}
          </group>
        ))}
        <mesh position={[-w * 0.3, 0.09, padD * 0.28]} castShadow>
          <boxGeometry args={[1, 0.18, 0.26]} />
          <meshStandardMaterial map={concreteTex()} color="#D6D1C6" />
        </mesh>
        <mesh position={[-w * 0.3, 0.182, padD * 0.28]}>
          <boxGeometry args={[0.92, 0.005, 0.18]} />
          <meshPhysicalMaterial color="#4B8FA0" roughness={0.05} clearcoat={1} />
        </mesh>
      </group>
      <Moving
        count={herd.list.length}
        colors={herd.colors}
        geometry={goatGeo()}
        material={PLANT.goat}
        place={(i, t, o) => {
          const g = herd.list[i];
          const a = g.a + t * g.sp;
          o.position.set(g.x + Math.cos(a) * g.rad, g.y + Math.abs(Math.sin(t * 3.2 + g.a)) * 0.006, g.z + Math.sin(a) * g.rad);
          // face along the walking circle, dipping the head to graze now and then
          o.rotation.set(0, -a - Math.PI / 2, -Math.max(0, Math.sin(t * 0.7 + g.a * 3)) * 0.16);
          o.scale.setScalar(g.s);
        }}
      />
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
  const n = 44;
  return (
    <group>
      <Ground w={w} d={d} tex={concreteTex()} color="#E3DED4" />
      {tanks.map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position-y={0.24} castShadow receiveShadow>
            <cylinderGeometry args={[R, R, 0.48, 40, 1, true]} />
            <meshStandardMaterial color="#1F63B4" roughness={0.42} side={THREE.DoubleSide} />
          </mesh>
          <mesh position-y={0.48} rotation-x={Math.PI / 2}>
            <torusGeometry args={[R, 0.032, 10, 48]} />
            <meshStandardMaterial color="#2B74C8" roughness={0.35} />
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

/* ───────────── Mud crab: 200 single-crab boxes on two double-sided racks, with a RAS filter line ───────────── */
const crabGeo = (() => {
  const body = new THREE.SphereGeometry(0.026, 12, 8).scale(1.35, 0.5, 0.95).toNonIndexed();
  const bits = [body];
  for (const q of [-1, 1]) {
    bits.push(new THREE.SphereGeometry(0.012, 8, 6).scale(1.2, 0.7, 1.5).translate(q * 0.03, 0, 0.026).toNonIndexed());
    for (let i = 0; i < 3; i++) bits.push(new THREE.CylinderGeometry(0.0025, 0.0015, 0.032, 5).rotateZ(q * 1.15).translate(q * 0.044, -0.004, -0.014 + i * 0.012).toNonIndexed());
  }
  return mergeGeometries(bits)!;
})();
const crabMat = new THREE.MeshStandardMaterial({ color: '#93602F', roughness: 0.5 });

export function CrabHouse({ w, d }: SP) {
  const H = 1.02;
  const cols = 10;
  const rows = 5;
  const rackL = w * 0.7;
  const x0 = -w * 0.455;
  const bw = rackL / cols;
  const bh = 0.142;
  const bd = 0.125;
  const y0 = 0.17;

  const p = useMemo(() => {
    const box: THREE.Matrix4[] = [];
    const face: THREE.Matrix4[] = [];
    const lip: THREE.Matrix4[] = [];
    const crabs: { x: number; y: number; z: number; q: number }[] = [];
    const posts: THREE.Matrix4[] = [];
    const shelf: THREE.Matrix4[] = [];
    const drops: THREE.Matrix4[] = [];
    for (const rz of [-d * 0.235, d * 0.235]) {
      for (let r = 0; r < rows; r++) {
        shelf.push(mat(x0 + rackL / 2, y0 + r * bh - 0.004, rz));
        for (let c = 0; c < cols; c++)
          for (const q of [-1, 1]) {
            const x = x0 + (c + 0.5) * bw;
            const y = y0 + r * bh + 0.055;
            const z = rz + q * (bd / 2 + 0.006);
            box.push(mat(x, y, z));
            face.push(mat(x, y - 0.012, z + q * (bd / 2 - 0.004)));
            lip.push(mat(x, y + 0.046, z + q * (bd / 2 - 0.002)));
            crabs.push({ x, y: y - 0.028, z: z + q * (bd / 2 + 0.004), q });
          }
      }
      for (let c = 0; c <= cols; c += 2) {
        for (const q of [-1, 1]) posts.push(mat(x0 + c * bw, 0.08 + (y0 + rows * bh) / 2, rz + q * (bd + 0.01)));
        drops.push(mat(x0 + c * bw, 0.1 + (y0 + rows * bh) / 2, rz));
      }
    }
    const frame: THREE.Matrix4[] = [];
    const n = 5;
    for (let i = 0; i <= n; i++) for (const q of [-1, 1]) frame.push(mat(-w * 0.48 + (i * w * 0.96) / n, H / 2 + 0.08, (q * d * 0.95) / 2));
    return { box, face, lip, crabs, posts, shelf, drops, frame };
  }, [w, d, rackL, x0, bw]);

  const pipe = { color: '#F3F4F0', roughness: 0.35 };
  const fx = w * 0.37;
  return (
    <group>
      <mesh position-y={0.04} receiveShadow castShadow>
        <boxGeometry args={[w, 0.08, d]} />
        <meshStandardMaterial map={concreteTex()} color="#E3DED4" roughness={0.75} />
      </mesh>
      {/* racks */}
      <Instanced matrices={p.shelf}>
        <boxGeometry args={[rackL, 0.008, bd * 2 + 0.03]} />
        <meshStandardMaterial color="#AEB6BA" metalness={0.7} roughness={0.35} />
      </Instanced>
      <Instanced matrices={p.posts}>
        <boxGeometry args={[0.014, y0 + rows * bh, 0.014]} />
        <meshStandardMaterial color="#8E979C" metalness={0.7} roughness={0.35} />
      </Instanced>
      <Instanced matrices={p.box}>
        <boxGeometry args={[bw - 0.012, 0.096, bd - 0.014]} />
        <meshStandardMaterial color="#23292C" roughness={0.55} />
      </Instanced>
      <Instanced matrices={p.face} castShadow={false}>
        <boxGeometry args={[bw - 0.026, 0.062, 0.006]} />
        <meshPhysicalMaterial color="#7CC4CE" roughness={0.08} clearcoat={1} envMapIntensity={1.4} />
      </Instanced>
      <Instanced matrices={p.lip} castShadow={false}>
        <boxGeometry args={[bw - 0.01, 0.012, 0.012]} />
        <meshStandardMaterial color="#E9ECEA" roughness={0.4} />
      </Instanced>
      <Moving
        count={p.crabs.length}
        geometry={crabGeo}
        material={crabMat}
        place={(i, t, o) => {
          const c = p.crabs[i];
          const k = Math.sin(t * (0.5 + (i % 5) * 0.09) + i * 1.7);
          o.position.set(c.x + k * bw * 0.16, c.y, c.z);
          o.rotation.set(c.q * 0.5, (c.q > 0 ? 0 : Math.PI) + k * 0.2, 0);
          o.scale.setScalar(0.88);
        }}
      />
      {/* water supply and return pipes */}
      <Instanced matrices={p.drops}>
        <cylinderGeometry args={[0.011, 0.011, y0 + rows * bh, 10]} />
        <meshStandardMaterial {...pipe} />
      </Instanced>
      {[-d * 0.235, d * 0.235].map((z) => (
        <group key={z}>
          <mesh position={[x0 + (rackL + 0.2) / 2, y0 + rows * bh + 0.1, z]} rotation-z={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.018, 0.018, rackL + 0.2, 12]} />
            <meshStandardMaterial {...pipe} />
          </mesh>
          <mesh position={[x0 + (rackL + 0.2) / 2, 0.115, z]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.022, 0.022, rackL + 0.2, 12]} />
            <meshStandardMaterial color="#7F8A8F" roughness={0.4} />
          </mesh>
          <mesh position={[x0 + rackL + 0.2, 0.48, z]}>
            <cylinderGeometry args={[0.018, 0.018, 0.82, 12]} />
            <meshStandardMaterial {...pipe} />
          </mesh>
        </group>
      ))}
      {/* filter line: biofilter, protein skimmer, sump and pump */}
      <mesh position={[fx, 0.31, -d * 0.27]} castShadow>
        <cylinderGeometry args={[0.14, 0.14, 0.46, 32]} />
        <meshStandardMaterial color="#1F63B4" roughness={0.38} />
      </mesh>
      <mesh position={[fx, 0.545, -d * 0.27]}>
        <cylinderGeometry args={[0.128, 0.128, 0.008, 32]} />
        <meshPhysicalMaterial color="#4FA6B4" roughness={0.05} clearcoat={1} />
      </mesh>
      <mesh position={[fx, 0.38, d * 0.04]} castShadow>
        <cylinderGeometry args={[0.055, 0.055, 0.6, 24]} />
        <meshPhysicalMaterial color="#DCEFF0" transparent opacity={0.6} roughness={0.08} clearcoat={1} />
      </mesh>
      <mesh position={[fx, 0.7, d * 0.04]}>
        <coneGeometry args={[0.06, 0.08, 24]} />
        <meshStandardMaterial color="#F3F4F0" roughness={0.4} />
      </mesh>
      <mesh position={[fx, 0.18, d * 0.3]} castShadow>
        <boxGeometry args={[0.3, 0.2, 0.24]} />
        <meshStandardMaterial color="#2B74C8" roughness={0.4} />
      </mesh>
      <mesh position={[fx, 0.283, d * 0.3]}>
        <boxGeometry args={[0.27, 0.006, 0.21]} />
        <meshPhysicalMaterial color="#4FA6B4" roughness={0.05} clearcoat={1} />
      </mesh>
      {/* steel frame, glass walls and clear polycarbonate roof */}
      <Instanced matrices={p.frame}>
        <boxGeometry args={[0.026, H, 0.026]} />
        <meshStandardMaterial color="#3C4A50" metalness={0.6} roughness={0.35} />
      </Instanced>
      {[-1, 1].flatMap((q) =>
        [0.1, H + 0.07].map((y) => (
          <group key={`${q}${y}`}>
            <mesh position={[0, y, (q * d * 0.95) / 2]}>
              <boxGeometry args={[w * 0.97, 0.026, 0.026]} />
              <meshStandardMaterial color="#3C4A50" metalness={0.6} roughness={0.35} />
            </mesh>
            <mesh position={[(q * w * 0.96) / 2, y, 0]}>
              <boxGeometry args={[0.026, 0.026, d * 0.95]} />
              <meshStandardMaterial color="#3C4A50" metalness={0.6} roughness={0.35} />
            </mesh>
          </group>
        )),
      )}
      <mesh position-y={H / 2 + 0.08}>
        <boxGeometry args={[w * 0.96, H, d * 0.94]} />
        <meshPhysicalMaterial color="#E4F5F3" transparent opacity={0.1} roughness={0.03} clearcoat={1} envMapIntensity={1.6} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {[-1, 1].map((q) => (
        <group key={`roof${q}`} position={[0, H + 0.2, q * d * 0.262]} rotation-x={q * 0.35}>
          <mesh>
            <boxGeometry args={[w * 1.05, 0.012, d * 0.57]} />
            <meshPhysicalMaterial color="#CDE9E6" transparent opacity={0.3} roughness={0.12} clearcoat={0.8} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          {[-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].map((x) => (
            <mesh key={x} position={[x * w * 1.03, 0, 0]}>
              <boxGeometry args={[0.022, 0.03, d * 0.57]} />
              <meshStandardMaterial color="#4F6B47" metalness={0.4} roughness={0.45} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, H + 0.302, 0]}>
        <boxGeometry args={[w * 1.06, 0.03, 0.05]} />
        <meshStandardMaterial color="#4F6B47" metalness={0.4} roughness={0.45} />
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
