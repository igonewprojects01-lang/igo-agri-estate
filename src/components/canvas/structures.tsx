import { useMemo } from 'react';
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
    const bodies: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    const coats = ['#F3EFE6', '#EDE6D8', '#8B5A3C', '#2B2522', '#C49A6C', '#F6F2EA', '#5C3B28'];
    const n = Math.max(5, Math.round(w * padD * 0.45));
    for (let i = 0; i < n; i++) {
      const x = (r() - 0.5) * (w - 0.6);
      const z = padZ + (r() - 0.5) * (padD - 0.4);
      const s = 0.85 + r() * 0.35;
      bodies.push(mat(x, 0, z, s, s, s, r() * Math.PI * 2));
      colors.push(jitter(coats[Math.floor(r() * coats.length)], r, 0.06));
    }
    return { bodies, colors };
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
      <InstancedX matrices={goats.bodies} colors={goats.colors} geometry={goatGeo()} material={PLANT.goat} />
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
  const tanks = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    const water: THREE.Matrix4[] = [];
    const cols = Math.max(1, Math.floor(w / 1.45));
    const rows = Math.max(1, Math.floor(d / 1.45));
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const x = -w / 2 + (w / cols) * (i + 0.5);
        const z = -d / 2 + (d / rows) * (j + 0.5);
        out.push(mat(x, 0.22, z));
        water.push(mat(x, 0.4, z));
      }
    return { out, water };
  }, [w, d]);
  return (
    <group>
      <Ground w={w} d={d} tex={concreteTex()} color="#E3DED4" />
      <Instanced matrices={tanks.out}>
        <cylinderGeometry args={[0.58, 0.58, 0.44, 28, 1, true]} />
        <meshStandardMaterial color="#2B5F9E" roughness={0.6} side={THREE.DoubleSide} />
      </Instanced>
      <Instanced matrices={tanks.water} castShadow={false}>
        <cylinderGeometry args={[0.56, 0.56, 0.02, 28]} />
        <meshPhysicalMaterial color="#2E6E62" roughness={0.04} metalness={0.05} clearcoat={1} clearcoatRoughness={0.02} envMapIntensity={1.8} />
      </Instanced>
      <Posts w={w} d={d} h={1.3} every={1.6} color="#7D858B" />
      <mesh position={[0, 1.32, 0]}>
        <boxGeometry args={[w, 0.02, d]} />
        <meshStandardMaterial color="#244D3A" transparent opacity={0.5} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh position={[w / 2 - 0.35, 0.3, d / 2 - 0.3]} castShadow>
        <boxGeometry args={[0.5, 0.6, 0.4]} />
        <meshStandardMaterial color="#D6D0C2" />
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
