import { useFrame } from '@react-three/fiber';
import { createContext, useContext, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ModelKey, Project } from '../../types';
import { Bake } from './Bake';
import { goatGeo } from './realism';
import { Instanced, S, concreteTex, mat, noPick, noiseNormal, rng, soilTex, ticker, useRepeatedTexture } from './three-utils';

/**
 * Procedural structures. Each draws inside a footprint of w (X) × d (Z) scene units,
 * centred on the origin at ground level, with its long axis along X.
 */
interface SP {
  w: number;
  d: number;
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

/** Tells Bake to leave this mesh alone */
const LIVE = { live: true };

/** Seconds between updates of moving animals: 0 is every frame. From high above they move less than a pixel per frame. */
export const AnimalStep = createContext(0);

/** Instances that move every frame. `place` positions the i-th one at time t. */
function Moving({ count, geometry, material, colors, place }: { count: number; geometry: THREE.BufferGeometry; material: THREE.Material; colors?: THREE.Color[]; place: (i: number, t: number, o: THREE.Object3D) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const painted = useRef<THREE.InstancedMesh | null>(null);
  const step = useContext(AnimalStep);
  const [due] = useState(ticker);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m || (!due(clock.elapsedTime, step && step + (m.id % 5) * 0.01) && painted.current === m)) return;
    if (painted.current !== m) {
      colors?.forEach((c, i) => m.setColorAt(i, c));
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
  return <instancedMesh key={count} ref={ref} args={[geometry, material, count]} userData={LIVE} castShadow frustumCulled={false} />;
}

const goatMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 });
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
            <meshStandardMaterial map={concreteTex()} color="#A83944" metalness={0.1} roughness={0.72} />
          </mesh>
          {[-0.22, 0.22].map((x) => (
            <mesh key={x} position={[x * w, 0.016, 0]}>
              <boxGeometry args={[w * 0.075, 0.012, panel * 0.8]} />
              <meshPhysicalMaterial color="#F2E9DC" roughness={0.25} clearcoat={0.6} />
            </mesh>
          ))}
          <Instanced matrices={Array.from({ length: Math.round((w + 0.2) / 0.16) }, (_, i) => mat(-(w + 0.16) / 2 + i * 0.16, 0.02, 0))} castShadow={false}>
            <boxGeometry args={[0.018, 0.012, panel + 0.03]} />
            <meshStandardMaterial color="#7C2630" metalness={0.1} roughness={0.72} />
          </Instanced>
        </group>
      ))}
      <mesh position={[0, ridge + 0.02, shedZ]} castShadow>
        <boxGeometry args={[w + 0.26, 0.03, 0.14]} />
        <meshStandardMaterial color="#7C2630" metalness={0.1} roughness={0.72} />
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
        material={goatMat}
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
  const body = new THREE.SphereGeometry(0.026, 8, 5).scale(1.35, 0.5, 0.95).toNonIndexed();
  const bits = [body];
  for (const q of [-1, 1]) {
    bits.push(new THREE.SphereGeometry(0.012, 6, 4).scale(1.2, 0.7, 1.5).translate(q * 0.03, 0, 0.026).toNonIndexed());
    for (let i = 0; i < 3; i++) bits.push(new THREE.CylinderGeometry(0.0025, 0.0015, 0.032, 3, 1, true).rotateZ(q * 1.15).translate(q * 0.044, -0.004, -0.014 + i * 0.012).toNonIndexed());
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

/** One hidden unit of every project, so the first one a visitor places appears without a pause. */
export function Stock({ projects }: { projects: Project[] }) {
  return (
    <AnimalStep.Provider value={1e9}>
      <group visible={false} raycast={noPick} userData={{ stock: true }}>
        {projects.map((p) => (
          <Structure key={p.id} model={p.model} w={Math.max(p.widthFt, p.depthFt) * S} d={Math.min(p.widthFt, p.depthFt) * S} seed={1} />
        ))}
      </group>
    </AnimalStep.Provider>
  );
}

export function Structure(p: SP & { model: ModelKey }) {
  return (
    <Bake id={`${p.model}-${p.w.toFixed(2)}-${p.d.toFixed(2)}`}>
      <Shape {...p} />
    </Bake>
  );
}

function Shape({ model, ...p }: SP & { model: ModelKey }) {
  switch (model) {
    case 'goat':
      return <GoatShed {...p} />;
    case 'crab':
      return <CrabHouse {...p} />;
    case 'biofloc':
      return <Biofloc {...p} />;
  }
}
