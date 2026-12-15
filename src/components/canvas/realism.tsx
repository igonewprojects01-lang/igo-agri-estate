import { Environment, Lightformer, Sky, SoftShadows } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hashStr, noiseNormal, rng } from './three-utils';

/* ═══════════════════ look: time of day & quality ═══════════════════ */
export type TimeOfDay = 'morning' | 'noon' | 'golden';
export type Quality = 'cinematic' | 'balanced';

export const TIMES: Record<
  TimeOfDay,
  { label: string; elev: number; azim: number; sun: string; sunI: number; hemiSky: string; hemiGround: string; hemiI: number; fog: string; turbidity: number; rayleigh: number; mie: number; exposure: number }
> = {
  morning: { label: 'Morning', elev: 16, azim: 105, sun: '#ffd9ae', sunI: 2.7, hemiSky: '#cfe0ff', hemiGround: '#6b6540', hemiI: 0.55, fog: '#e4e2da', turbidity: 6, rayleigh: 1.6, mie: 0.006, exposure: 1.0 },
  noon: { elev: 58, azim: 160, label: 'Midday', sun: '#fff5e6', sunI: 3.2, hemiSky: '#d9e9ff', hemiGround: '#6f7048', hemiI: 0.6, fog: '#dfe8ee', turbidity: 4, rayleigh: 1.0, mie: 0.004, exposure: 0.95 },
  golden: { label: 'Golden hour', elev: 8, azim: 250, sun: '#ffac5e', sunI: 2.8, hemiSky: '#f2c9a2', hemiGround: '#5e5034', hemiI: 0.5, fog: '#f0cfa8', turbidity: 9, rayleigh: 2.4, mie: 0.008, exposure: 1.05 },
};

export function sunDirection(t: TimeOfDay): THREE.Vector3 {
  const { elev, azim } = TIMES[t];
  const e = THREE.MathUtils.degToRad(elev);
  const a = THREE.MathUtils.degToRad(azim);
  return new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize();
}

/* ═══════════════════ wind ═══════════════════ */
export const WIND = { uTime: { value: 0 } };

export function WindClock() {
  useFrame((s) => {
    WIND.uTime.value = s.clock.elapsedTime;
  });
  return null;
}

const f4 = (n: number) => n.toFixed(4);

/**
 * MeshStandardMaterial whose vertices sway in the wind. Sway grows with the square of
 * height (or distance from the trunk for palm crowns), phase-shifted per instance.
 */
export function windMaterial(params: THREE.MeshStandardMaterialParameters, w: { amp: number; hScale: number; freq?: number; radial?: boolean }) {
  const m = new THREE.MeshStandardMaterial(params);
  const freq = w.freq ?? 1.6;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = WIND.uTime;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 wIp = vec3(0.0);
        #ifdef USE_INSTANCING
          wIp = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #endif
        float wH = ${w.radial ? 'length(position.xz)' : 'max(position.y, 0.0)'} * ${f4(w.hScale)};
        float wS = sin(uTime * ${f4(freq)} + wIp.x * 0.8 + wIp.z * 0.6) * 0.7 + sin(uTime * ${f4(freq * 2.3)} + wIp.x * 2.1 + wIp.z * 1.3) * 0.3;
        transformed.x += wS * ${f4(w.amp)} * wH * wH;
        transformed.z += cos(uTime * ${f4(freq * 0.7)} + wIp.z * 1.1) * ${f4(w.amp * 0.5)} * wH * wH;`,
      );
  };
  m.customProgramCacheKey = () => `wind-${w.amp}-${w.hScale}-${freq}-${w.radial ? 1 : 0}`;
  return m;
}

/* ═══════════════════ instanced mesh with per-instance colour ═══════════════════ */
export function InstancedX({
  matrices,
  colors,
  geometry,
  material,
  castShadow = true,
  receiveShadow = true,
}: {
  matrices: THREE.Matrix4[];
  colors?: THREE.Color[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
    if (colors) colors.forEach((c, i) => m.setColorAt(i, c));
    m.count = matrices.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    m.computeBoundingBox();
  }, [matrices, colors]);
  if (!matrices.length) return null;
  return <instancedMesh key={matrices.length} ref={ref} args={[geometry, material, matrices.length]} castShadow={castShadow} receiveShadow={receiveShadow} />;
}

/* ═══════════════════ shared geometries (built once) ═══════════════════ */
const geoCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) geoCache.set(key, (g = make()));
  return g;
}

/** Tapered grass blade, 1 unit tall (scale per instance). */
export const bladeGeo = () =>
  cached('blade', () => {
    const g = new THREE.PlaneGeometry(0.16, 1, 1, 4);
    g.translate(0, 0.5, 0);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setX(i, p.getX(i) * (1 - y) ** 1.2);
      p.setZ(i, y * y * 0.18);
    }
    const n = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0.35);
    return g;
  });

/** Organic broadleaf crown: a few displaced spheres merged. Unit-ish radius. */
export const crownGeo = (variant = 0) =>
  cached(`crown${variant}`, () => {
    const r = rng(1234 + variant * 77);
    const parts: THREE.BufferGeometry[] = [];
    const n = 6;
    for (let i = 0; i < n; i++) {
      const s = new THREE.IcosahedronGeometry(0.42 + r() * 0.22, 2);
      const a = (i / n) * Math.PI * 2 + r();
      s.translate(Math.cos(a) * 0.32 * r(), (r() - 0.3) * 0.35, Math.sin(a) * 0.32 * r());
      parts.push(s);
    }
    const top = new THREE.IcosahedronGeometry(0.5, 2);
    top.translate(0, 0.28, 0);
    parts.push(top);
    const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const k = 1 + (Math.sin(x * 9.1 + z * 4.3) * Math.cos(y * 7.7 + x * 3.1)) * 0.07;
      p.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals();
    return g;
  });

export const trunkGeo = () =>
  cached('trunk', () => {
    const g = new THREE.CylinderGeometry(0.06, 0.1, 1, 7, 3);
    g.translate(0, 0.5, 0);
    return g;
  });

/** Slightly curved coconut trunk, 1 unit tall. */
export const palmTrunkGeo = () =>
  cached('palmTrunk', () => {
    const g = new THREE.CylinderGeometry(0.035, 0.05, 1, 8, 10);
    g.translate(0, 0.5, 0);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setX(i, p.getX(i) + y * y * 0.12);
      // trunk rings
      const ring = 1 + Math.sin(y * 70) * 0.06;
      p.setX(i, p.getX(i) * ring);
      p.setZ(i, p.getZ(i) * ring);
    }
    g.computeVertexNormals();
    return g;
  });

/** Coconut crown: drooping fronds radiating from the top (origin at trunk top). */
export const palmCrownGeo = () =>
  cached('palmCrown', () => {
    const fronds: THREE.BufferGeometry[] = [];
    const n = 11;
    for (let i = 0; i < n; i++) {
      const g = new THREE.PlaneGeometry(0.16, 0.62, 2, 10);
      g.translate(0, 0.31, 0);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k);
        const x = p.getX(k);
        const t = y / 0.62;
        // taper, fold along the rib and droop with length
        p.setX(k, x * (1 - t * 0.85));
        p.setZ(k, Math.abs(x) * 0.6 - t * t * 0.38);
        p.setY(k, y * 0.9);
      }
      g.rotateX(-Math.PI / 2 + 0.35 + (i % 2) * 0.25);
      g.rotateY((i / n) * Math.PI * 2);
      fronds.push(g.toNonIndexed());
    }
    const nuts = new THREE.IcosahedronGeometry(0.05, 1).toNonIndexed();
    nuts.translate(0.04, -0.04, 0.02);
    const nuts2 = new THREE.IcosahedronGeometry(0.05, 1).toNonIndexed();
    nuts2.translate(-0.04, -0.05, -0.02);
    // nuts need the same attributes as fronds
    const g = mergeGeometries([...fronds, nuts, nuts2].map((x) => {
      x.deleteAttribute('uv');
      return x;
    }))!;
    g.computeVertexNormals();
    return g;
  });

/** Goat: body, neck, head, ears, legs and tail, ~0.25 units long. */
export const goatGeo = () =>
  cached('goat', () => {
    const parts: THREE.BufferGeometry[] = [];
    const body = new THREE.SphereGeometry(0.06, 12, 8);
    body.scale(1.8, 1, 1);
    body.translate(0, 0.13, 0);
    parts.push(body);
    const neck = new THREE.CylinderGeometry(0.022, 0.03, 0.08, 6);
    neck.rotateZ(-0.6);
    neck.translate(0.11, 0.18, 0);
    parts.push(neck);
    const head = new THREE.SphereGeometry(0.032, 10, 8);
    head.scale(1.5, 1, 0.9);
    head.translate(0.15, 0.215, 0);
    parts.push(head);
    for (const s of [-1, 1]) {
      const ear = new THREE.BoxGeometry(0.035, 0.008, 0.016);
      ear.rotateX(s * 0.5);
      ear.translate(0.14, 0.21, s * 0.035);
      parts.push(ear);
    }
    for (const [x, z] of [
      [0.07, 0.03],
      [0.07, -0.03],
      [-0.07, 0.03],
      [-0.07, -0.03],
    ]) {
      const leg = new THREE.CylinderGeometry(0.009, 0.007, 0.1, 5);
      leg.translate(x, 0.05, z);
      parts.push(leg);
    }
    const tail = new THREE.ConeGeometry(0.012, 0.04, 5);
    tail.rotateZ(1.1);
    tail.translate(-0.115, 0.16, 0);
    parts.push(tail);
    const g = mergeGeometries(parts.map((p) => {
      const q = p.toNonIndexed();
      q.deleteAttribute('uv');
      return q;
    }))!;
    g.computeVertexNormals();
    return g;
  });

/** Bushy plant (vegetables, flowers' foliage), ~1 unit. */
export const bushGeo = () =>
  cached('bush', () => {
    const r = rng(99);
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const s = new THREE.IcosahedronGeometry(0.3 + r() * 0.15, 1);
      s.translate((r() - 0.5) * 0.35, 0.3 + r() * 0.2, (r() - 0.5) * 0.35);
      parts.push(s.toNonIndexed());
    }
    const g = mergeGeometries(parts)!;
    g.computeVertexNormals();
    return g;
  });

/** Dragon-fruit plant: drooping triangular cactus arms over a pole. */
export const cactusGeo = () =>
  cached('cactus', () => {
    const parts: THREE.BufferGeometry[] = [];
    const n = 8;
    for (let i = 0; i < n; i++) {
      const arm = new THREE.CylinderGeometry(0.018, 0.026, 0.32, 3, 4);
      const p = arm.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k) + 0.16;
        p.setX(k, p.getX(k) + y * y * 1.6);
      }
      arm.rotateZ(-0.25);
      arm.translate(0.02, -0.05, 0);
      arm.rotateY((i / n) * Math.PI * 2);
      parts.push(arm.toNonIndexed());
    }
    const g = mergeGeometries(parts)!;
    g.computeVertexNormals();
    return g;
  });

/* ═══════════════════ value noise ═══════════════════ */
function hash2(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function vnoise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, o = 4) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < o; i++) {
    s += a * vnoise(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

/* ═══════════════════ terrain & countryside ═══════════════════ */
export interface TerrainSpec {
  /** half extents of the flat estate area, scene units */
  hw: number;
  hd: number;
  size: number;
}

export function makeHeight(spec: TerrainSpec) {
  return (x: number, z: number) => {
    const dx = Math.max(0, Math.abs(x) - spec.hw);
    const dz = Math.max(0, Math.abs(z) - spec.hd);
    const d = Math.hypot(dx, dz);
    const ramp = THREE.MathUtils.smoothstep(d, 2, 2 + spec.size * 0.12);
    const hills = fbm(x * 0.018 + 3.1, z * 0.018 - 1.7, 5) - 0.42;
    return ramp * hills * spec.size * 0.09 - 0.03;
  };
}

let patchTex: THREE.CanvasTexture | null = null;
/** Patchwork of farm fields (paddy, sugarcane, ploughed soil, coconut groves) with bunds. */
export function farmPatchwork() {
  if (patchTex) return patchTex;
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const r = rng(hashStr('patchwork'));
  const fields = ['#6F8B3A', '#7E9A44', '#8FA552', '#A39B5E', '#8B7550', '#5F7D35', '#9DAA5C', '#B5A868', '#71864A', '#87743F'];
  g.fillStyle = '#7A7A48';
  g.fillRect(0, 0, size, size);
  const cells = 7;
  const cs = size / cells;
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const split = r() > 0.5;
      const parts = split ? 2 : 1;
      for (let k = 0; k < parts; k++) {
        const x = i * cs + (split && r() > 0.5 ? k * (cs / 2) : 0);
        const y = j * cs + (split && r() <= 0.5 ? k * (cs / 2) : 0);
        const w = split ? cs / 2 : cs;
        const h = cs;
        g.fillStyle = fields[Math.floor(r() * fields.length)];
        g.fillRect(x + 2, y + 2, w - 4, h - 4);
        // crop rows
        g.globalAlpha = 0.18;
        g.strokeStyle = r() > 0.5 ? '#3E5222' : '#C8BC85';
        g.lineWidth = 1.2;
        const vertical = r() > 0.5;
        for (let s = 3; s < (vertical ? w : h); s += 4 + r() * 2) {
          g.beginPath();
          if (vertical) {
            g.moveTo(x + s, y + 2);
            g.lineTo(x + s, y + h - 2);
          } else {
            g.moveTo(x + 2, y + s);
            g.lineTo(x + w - 2, y + s);
          }
          g.stroke();
        }
        g.globalAlpha = 1;
      }
    }
  // grain
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(40,50,20,0.12)' : 'rgba(220,210,160,0.08)';
    g.fillRect(r() * size, r() * size, 2, 2);
  }
  patchTex = new THREE.CanvasTexture(c);
  patchTex.wrapS = patchTex.wrapT = THREE.RepeatWrapping;
  patchTex.colorSpace = THREE.SRGBColorSpace;
  patchTex.anisotropy = 8;
  return patchTex;
}

export function Terrain({ spec, height }: { spec: TerrainSpec; height: (x: number, z: number) => number }) {
  const geo = useMemo(() => {
    const seg = 180;
    const g = new THREE.PlaneGeometry(spec.size, spec.size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    return g;
  }, [spec, height]);
  const map = useMemo(() => {
    const t = farmPatchwork().clone();
    t.repeat.set(spec.size / 60, spec.size / 60);
    t.needsUpdate = true;
    return t;
  }, [spec.size]);
  const normal = useMemo(() => {
    const t = noiseNormal('terrain', 3).clone();
    t.repeat.set(spec.size / 6, spec.size / 6);
    t.needsUpdate = true;
    return t;
  }, [spec.size]);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial map={map} normalMap={normal} normalScale={new THREE.Vector2(0.6, 0.6)} roughness={0.97} />
    </mesh>
  );
}

/** Trees and coconut palms scattered over the countryside, avoiding the estate. */
export function Countryside({ spec, height, density = 1, keepOut }: { spec: TerrainSpec; height: (x: number, z: number) => number; density?: number; keepOut?: (x: number, z: number) => boolean }) {
  const data = useMemo(() => {
    const r = rng(hashStr(`country${spec.hw}${spec.hd}`));
    const tT: THREE.Matrix4[] = [];
    const tC: THREE.Matrix4[] = [];
    const tCol: THREE.Color[] = [];
    const pT: THREE.Matrix4[] = [];
    const pC: THREE.Matrix4[] = [];
    const pCol: THREE.Color[] = [];
    const R = spec.size * 0.45;
    const greens = ['#3F6A2C', '#4C7A32', '#557F36', '#36602A', '#5E8A3B', '#46702F'];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const add = (list: THREE.Matrix4[], x: number, y: number, z: number, s: number, ry: number, sy = s, tilt = 0) => {
      e.set(tilt, ry, tilt * 0.5);
      q.setFromEuler(e);
      list.push(m.clone().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, sy, s)));
    };
    const n = Math.round(1600 * density);
    // clustered placement: groves and hedgerows
    const groves = Array.from({ length: 40 }, () => [(r() - 0.5) * 2 * R, (r() - 0.5) * 2 * R, 3 + r() * 9, r() > 0.45] as const);
    for (let i = 0; i < n; i++) {
      const gv = groves[Math.floor(r() * groves.length)];
      const ang = r() * Math.PI * 2;
      const rad = Math.sqrt(r()) * gv[2];
      const x = gv[0] + Math.cos(ang) * rad;
      const z = gv[1] + Math.sin(ang) * rad;
      if (Math.abs(x) < spec.hw + 2.5 && Math.abs(z) < spec.hd + 2.5) continue;
      if (keepOut?.(x, z)) continue;
      const y = height(x, z);
      if (gv[3]) {
        const s = 2.2 + r() * 1.6;
        add(pT, x, y, z, s, r() * 6, s, (r() - 0.5) * 0.12);
        const top = pT[pT.length - 1];
        const tip = new THREE.Vector3(0.12, 1, 0).applyMatrix4(top);
        add(pC, tip.x, tip.y, tip.z, s * 0.9, r() * 6);
        pCol.push(new THREE.Color(greens[Math.floor(r() * greens.length)]).offsetHSL(0.02, 0.05, (r() - 0.5) * 0.08));
      } else {
        const s = 0.8 + r() * 1.1;
        add(tT, x, y, z, s, r() * 6, s * (1 + r() * 0.4));
        add(tC, x, y + 1.05 * s, z, s * 1.25, r() * 6, s * (0.95 + r() * 0.3));
        tCol.push(new THREE.Color(greens[Math.floor(r() * greens.length)]).offsetHSL(0, 0, (r() - 0.5) * 0.1));
      }
    }
    return { tT, tC, tCol, pT, pC, pCol };
  }, [spec, height, density, keepOut]);

  const mats = useMemo(
    () => ({
      bark: new THREE.MeshStandardMaterial({ color: '#5A4632', roughness: 0.95 }),
      palmBark: new THREE.MeshStandardMaterial({ color: '#7B6A55', roughness: 0.9 }),
      leaf: windMaterial({ color: '#ffffff', roughness: 0.82 }, { amp: 0.05, hScale: 1.2, freq: 1.1 }),
      frond: windMaterial({ color: '#ffffff', roughness: 0.7, side: THREE.DoubleSide }, { amp: 0.12, hScale: 1.4, freq: 1.4, radial: true }),
    }),
    [],
  );
  return (
    <group>
      <InstancedX matrices={data.tT} geometry={trunkGeo()} material={mats.bark} />
      <InstancedX matrices={data.tC} colors={data.tCol} geometry={crownGeo(0)} material={mats.leaf} />
      <InstancedX matrices={data.pT} geometry={palmTrunkGeo()} material={mats.palmBark} />
      <InstancedX matrices={data.pC} colors={data.pCol} geometry={palmCrownGeo()} material={mats.frond} />
    </group>
  );
}

/** Dense swaying grass over an area (scene coords), skipping excluded spots. */
export function Grass({ inside, bounds, count, height = 0.12, seed = 'grass' }: { inside: (x: number, z: number) => boolean; bounds: [number, number, number, number]; count: number; height?: number; seed?: string }) {
  const data = useMemo(() => {
    const r = rng(hashStr(seed));
    const mats: THREE.Matrix4[] = [];
    const cols: THREE.Color[] = [];
    const [x0, z0, x1, z1] = bounds;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const palette = ['#6C8F38', '#7EA143', '#5D8031', '#8DAA4C', '#A2B45A', '#6F9640'];
    let tries = 0;
    while (mats.length < count && tries < count * 4) {
      tries++;
      const x = x0 + r() * (x1 - x0);
      const z = z0 + r() * (z1 - z0);
      if (!inside(x, z)) continue;
      const h = height * (0.55 + r() * 0.9);
      e.set((r() - 0.5) * 0.4, r() * Math.PI * 2, (r() - 0.5) * 0.4);
      q.setFromEuler(e);
      mats.push(m.clone().compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(h * 0.9, h, h)));
      cols.push(new THREE.Color(palette[Math.floor(r() * palette.length)]).offsetHSL(0, 0, (r() - 0.5) * 0.08));
    }
    return { mats, cols };
  }, [inside, bounds, count, height, seed]);
  const mat = useMemo(() => windMaterial({ color: '#ffffff', roughness: 0.75, side: THREE.DoubleSide }, { amp: 0.035, hScale: 1, freq: 2.1 }), []);
  return <InstancedX matrices={data.mats} colors={data.cols} geometry={bladeGeo()} material={mat} castShadow={false} />;
}

/* ═══════════════════ lighting, sky, environment ═══════════════════ */
export function SceneLighting({ time, ext, center = [0, 0, 0], quality }: { time: TimeOfDay; ext: number; center?: [number, number, number]; quality: Quality }) {
  const T = TIMES[time];
  const dir = useMemo(() => sunDirection(time), [time]);
  const dist = ext * 2.2 + 30;
  const sunPos = dir.clone().multiplyScalar(dist).add(new THREE.Vector3(...center));
  const half = ext * 0.85 + 4;
  const light = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.set(...center);
    l.target.updateMatrixWorld();
    l.shadow.needsUpdate = true;
  }, [center, time]);
  return (
    <>
      <Sky distance={45000} sunPosition={dir.clone().multiplyScalar(1000).toArray()} turbidity={T.turbidity} rayleigh={T.rayleigh} mieCoefficient={T.mie} mieDirectionalG={0.86} />
      <fog attach="fog" args={[T.fog, ext * 3.2 + 20, ext * 11 + 160]} />
      <hemisphereLight args={[T.hemiSky, T.hemiGround, T.hemiI]} />
      <directionalLight
        ref={light}
        position={sunPos.toArray()}
        intensity={T.sunI}
        color={T.sun}
        castShadow
        shadow-mapSize={quality === 'cinematic' ? [4096, 4096] : [2048, 2048]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.025}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-near={1}
        shadow-camera-far={dist * 2 + ext * 2}
      />
      {quality === 'cinematic' && <SoftShadows size={14} samples={12} focus={0.55} />}
      <Environment resolution={256} frames={1} key={time}>
        <color attach="background" args={[T.hemiSky]} />
        <Lightformer form="rect" intensity={T.sunI * 2.2} color={T.sun} position={dir.clone().multiplyScalar(10).toArray()} scale={[5, 5, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" intensity={0.9} color={T.hemiSky} position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={14} />
        <Lightformer form="rect" intensity={0.5} color={T.hemiGround} position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[30, 30, 1]} />
        <Lightformer form="rect" intensity={0.6} color={T.fog} position={[-10, 2, -6]} scale={[12, 4, 1]} target={[0, 0, 0]} />
      </Environment>
    </>
  );
}

/** Renderer settings: physically based output, ACES tone mapping (in post when cinematic). */
export function RendererSetup({ quality, time }: { quality: Quality; time: TimeOfDay }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.toneMapping = quality === 'cinematic' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = TIMES[time].exposure;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
  }, [gl, quality, time]);
  return null;
}

/** Ambient occlusion, bloom, filmic tone mapping, vignette and SMAA. */
export function PostFX({ quality, aoRadius = 0.6, vignette = 0.5 }: { quality: Quality; aoRadius?: number; vignette?: number }) {
  if (quality !== 'cinematic') return null;
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO halfRes aoRadius={aoRadius} intensity={2.2} distanceFalloff={0.8} quality="medium" />
      <Bloom mipmapBlur luminanceThreshold={0.92} luminanceSmoothing={0.2} intensity={0.35} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.28} darkness={vignette} />
      <SMAA />
    </EffectComposer>
  );
}
