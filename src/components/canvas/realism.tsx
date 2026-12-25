import { Environment, Lightformer } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hashStr, noPick, noiseNormal, rng } from './three-utils';

/* ═══════════════════ look: time of day & quality ═══════════════════ */
export type TimeOfDay = 'morning' | 'noon' | 'golden';
export type Quality = 'cinematic' | 'balanced';

export const TIMES: Record<
  TimeOfDay,
  { label: string; elev: number; azim: number; sun: string; sunI: number; hemiSky: string; hemiGround: string; hemiI: number; fog: string; zenith: string; cloud: string; exposure: number }
> = {
  morning: { label: 'Morning', elev: 30, azim: 95, sun: '#ffd9ae', sunI: 4.4, hemiSky: '#a7bcdc', hemiGround: '#6b6540', hemiI: 0.45, fog: '#dbe5e4', zenith: '#4f93cc', cloud: '#fffaf2', exposure: 1.0 },
  noon: { elev: 58, azim: 160, label: 'Midday', sun: '#fff5e6', sunI: 3.2, hemiSky: '#d9e9ff', hemiGround: '#6f7048', hemiI: 0.6, fog: '#d8e6ee', zenith: '#3a80c4', cloud: '#ffffff', exposure: 0.95 },
  golden: { label: 'Golden hour', elev: 8, azim: 250, sun: '#ffac5e', sunI: 2.8, hemiSky: '#f2c9a2', hemiGround: '#5e5034', hemiI: 0.5, fog: '#f0cfa8', zenith: '#6d8fb9', cloud: '#ffdcb4', exposure: 1.05 },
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

/** Light from the whole sky. Glossy materials get it from the environment picture; matte ones get it here. */
const FILL = { value: new THREE.Color() };
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
function skyFill(shader: Shader, strength: number) {
  shader.uniforms.uFill = FILL;
  shader.fragmentShader = 'uniform vec3 uFill;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uFill * ${f4(strength)};`);
}

/** Matte ground. Land covers most of the picture, so it skips the glossy shading it would not show anyway. */
export function GroundMaterial({ map, normalMap, bump, color = '#ffffff' }: { map: THREE.Texture; normalMap: THREE.Texture; bump: number; color?: string }) {
  const m = useMemo(() => {
    const g = new THREE.MeshLambertMaterial({ map, normalMap, normalScale: new THREE.Vector2(bump, bump), color });
    g.onBeforeCompile = (s) => skyFill(s, 1);
    g.customProgramCacheKey = () => 'ground';
    return g;
  }, [map, normalMap, bump, color]);
  return <primitive object={m} attach="material" />;
}

interface Wind {
  amp: number;
  hScale: number;
  freq?: number;
  radial?: boolean;
}

/**
 * Makes the vertices of a material sway in the wind. Sway grows with the square of
 * height (or distance from the trunk for palm crowns), phase-shifted per instance.
 */
function sway<T extends THREE.Material>(m: T, w: Wind, leafy = false): T {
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
    if (!leafy) return;
    // both faces of a leaf are lit alike
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    skyFill(shader, 0.62);
  };
  m.customProgramCacheKey = () => `wind-${w.amp}-${w.hScale}-${freq}-${w.radial ? 1 : 0}-${leafy ? 1 : 0}`;
  return m;
}

/** Leaves and grass fill much of the picture, so they use simple matte shading. */
const leafMaterial = (params: THREE.MeshLambertMaterialParameters, w: Wind) => sway(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...params }), w, true);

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
    const g = new THREE.PlaneGeometry(0.16, 1, 1, 2);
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

/** Leaf shapes with their cut-out in the alpha channel. Clear pixels keep the leaf colour, so edges have no dark fringe. */
function cutout(w: number, h: number, base: string, draw: (g: CanvasRenderingContext2D, paint: boolean) => void) {
  const layer = (paint: boolean) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = paint ? base : '#000';
    g.fillRect(0, 0, w, h);
    draw(g, paint);
    return g.getImageData(0, 0, w, h).data;
  };
  const px = new Uint8Array(layer(true));
  const mask = layer(false);
  for (let i = 0; i < px.length; i += 4) px[i + 3] = mask[i];
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** A spray of broad leaves around its centre. */
const leafSpray = () =>
  cutout(256, 256, '#C9D8AC', (g, paint) => {
    const r = rng(4711);
    for (let i = 0; i < 95; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 96;
      const len = 17 + r() * 13;
      const turn = a + (r() - 0.5) * 1.7;
      const v = Math.round(168 + r() * 82);
      g.save();
      g.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d);
      g.rotate(turn);
      g.fillStyle = paint ? `rgb(${v - 6},${v + 4},${v - 44})` : '#fff';
      g.beginPath();
      g.moveTo(-len, 0);
      g.quadraticCurveTo(-len * 0.1, -len * 0.62, len, 0);
      g.quadraticCurveTo(-len * 0.1, len * 0.62, -len, 0);
      g.fill();
      if (paint) {
        g.strokeStyle = 'rgba(80,100,50,0.45)';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(-len, 0);
        g.lineTo(len, 0);
        g.stroke();
      }
      g.restore();
    }
  });

/** One coconut frond: a rib with narrow leaflets, base at the top of the picture. */
const frondLeaflets = () =>
  cutout(128, 512, '#CBD69C', (g, paint) => {
    const r = rng(815);
    for (let i = 0; i < 40; i++) {
      const k = i / 39;
      const y = 40 + k * 430;
      const reach = 61 * Math.min(1, 0.5 + k * 2.4) * (1 - k ** 3 * 0.7);
      for (const s of [-1, 1]) {
        const v = Math.round(176 + r() * 74);
        g.fillStyle = paint ? `rgb(${v + 4},${v + 6},${v - 60})` : '#fff';
        const tipY = y + reach * (0.62 + k * 0.5) + r() * 9;
        g.beginPath();
        g.moveTo(64, y - 3.6);
        g.quadraticCurveTo(64 + s * reach * 0.62, y + reach * 0.16, 64 + s * reach, tipY);
        g.quadraticCurveTo(64 + s * reach * 0.5, y + reach * 0.16 + 9, 64, y + 3.6);
        g.fill();
      }
    }
    g.fillStyle = paint ? '#D8D2A2' : '#fff';
    g.beginPath();
    g.moveTo(59, 0);
    g.lineTo(69, 0);
    g.lineTo(65.5, 500);
    g.lineTo(62.5, 500);
    g.fill();
  });

/**
 * Broadleaf crown, about 1 unit in radius: cards of leaves facing outward all around, lit as one
 * round mass and darker underneath. 'far' has fewer, larger cards for the trees on the horizon.
 */
export const crownGeo = (variant = 0, lod: 'near' | 'far' = 'near') =>
  cached(`crown${variant}${lod}`, () => {
    const r = rng(1234 + variant * 77);
    const near = lod === 'near';
    const n = near ? 40 : 12;
    const parts: THREE.BufferGeometry[] = [];
    const o = new THREE.Object3D();
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.5) / n) * 1.6;
      const a = i * 2.39996 + r() * 0.7;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const rad = near ? 0.4 + r() * 0.32 : 0.34 + r() * 0.16;
      const size = (near ? 0.78 : 1.22) * (0.82 + r() * 0.36);
      o.position.set(Math.cos(a) * ring * rad, y * rad * 0.86 + 0.06, Math.sin(a) * ring * rad);
      o.lookAt(Math.cos(a) * ring * 4 + (r() - 0.5) * 4, y * 4 + (r() - 0.5) * 4, Math.sin(a) * ring * 4 + (r() - 0.5) * 4);
      o.rotateZ(r() * 6.28);
      o.updateMatrix();
      const g = new THREE.PlaneGeometry(size, size);
      g.applyMatrix4(o.matrix);
      const p = g.attributes.position as THREE.BufferAttribute;
      const nor = g.attributes.normal as THREE.BufferAttribute;
      const shade = new Float32Array(p.count * 3);
      const tone = 0.9 + r() * 0.2;
      for (let k = 0; k < p.count; k++) {
        v.fromBufferAttribute(p, k);
        const lit = Math.min(1, Math.max(0, (v.y + 0.6) / 1.3));
        const s = (0.46 + 0.62 * lit) * tone;
        shade.set([s, s, s], k * 3);
        v.y += 0.25;
        v.normalize();
        nor.setXYZ(k, v.x, v.y, v.z);
      }
      g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
      parts.push(g);
    }
    return mergeGeometries(parts)!;
  });

export const trunkGeo = () =>
  cached('trunk', () => {
    const g = new THREE.CylinderGeometry(0.06, 0.1, 1, 7, 3);
    g.translate(0, 0.5, 0);
    return g;
  });

/** Slightly curved coconut trunk, 1 unit tall. */
export const palmTrunkGeo = (lod: 'near' | 'far' = 'near') =>
  cached(`palmTrunk${lod}`, () => {
    const g = lod === 'near' ? new THREE.CylinderGeometry(0.035, 0.05, 1, 7, 6) : new THREE.CylinderGeometry(0.035, 0.05, 1, 4, 2);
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
export const palmCrownGeo = (lod: 'near' | 'far' = 'near') =>
  cached(`palmCrown${lod}`, () => {
    const near = lod === 'near';
    const n = near ? 15 : 9;
    const parts: THREE.BufferGeometry[] = [];
    const r = rng(77);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const len = 0.6 + r() * 0.12;
      const g = new THREE.PlaneGeometry(near ? 0.25 : 0.32, len, 2, near ? 6 : 3);
      g.translate(0, len / 2, 0);
      const p = g.attributes.position as THREE.BufferAttribute;
      const droop = 0.3 + (i % 3) * 0.12;
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k) / len;
        // leaflets fold down from the rib and the frond bends under its own weight
        p.setZ(k, -Math.abs(p.getX(k)) * 0.55 - y * y * droop);
        p.setY(k, p.getY(k) * 0.93);
      }
      g.rotateX(-Math.PI / 2 + 0.95 - (i % 3) * 0.42);
      g.rotateY(i * 2.39996 + r() * 0.3);
      g.computeVertexNormals();
      const nor = g.attributes.normal as THREE.BufferAttribute;
      const shade = new Float32Array(p.count * 3);
      for (let k = 0; k < p.count; k++) {
        v.fromBufferAttribute(nor, k);
        if (v.y < 0) v.negate();
        v.y += 0.5;
        v.normalize();
        nor.setXYZ(k, v.x, v.y, v.z);
        const s = 0.62 + 0.5 * Math.min(1, Math.hypot(p.getX(k), p.getZ(k)) / 0.5) - (i % 3) * 0.08;
        shade.set([s, s, s], k * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
      parts.push(g);
    }
    return mergeGeometries(parts)!;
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
    return ramp * hills * spec.size * 0.055 - 0.03;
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
    const seg = 120;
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
      <GroundMaterial map={map} normalMap={normal} bump={0.6} />
    </mesh>
  );
}

const BARK = new THREE.MeshStandardMaterial({ color: '#5A4632', roughness: 0.95 });
const PALM_BARK = new THREE.MeshStandardMaterial({ color: '#7B6A55', roughness: 0.9 });
let leafMats: { leaf: THREE.Material; frond: THREE.Material } | null = null;
/** Made on first use, because their pictures are drawn in the browser. */
export function leaves() {
  leafMats ??= {
    leaf: leafMaterial({ map: leafSpray(), vertexColors: true, alphaTest: 0.42, alphaToCoverage: true }, { amp: 0.05, hScale: 1.2, freq: 1.1 }),
    frond: leafMaterial({ map: frondLeaflets(), vertexColors: true, alphaTest: 0.4, alphaToCoverage: true }, { amp: 0.12, hScale: 1.4, freq: 1.4, radial: true }),
  };
  return leafMats;
}

/** One field of the patchwork picture, in scene units (seven fields across a 60-unit tile). */
const FIELD = 60 / 7;

interface Grove {
  trunks: THREE.Matrix4[];
  crowns: THREE.Matrix4[];
  crownColors: THREE.Color[];
  palms: THREE.Matrix4[];
  fronds: THREE.Matrix4[];
  frondColors: THREE.Color[];
}
const emptyGrove = (): Grove => ({ trunks: [], crowns: [], crownColors: [], palms: [], fronds: [], frondColors: [] });

/** Trees and coconut palms scattered over the countryside, avoiding the estate. */
export function Countryside({ spec, height, density = 1, keepOut }: { spec: TerrainSpec; height: (x: number, z: number) => number; density?: number; keepOut?: (x: number, z: number) => boolean }) {
  const groves = useMemo(() => {
    const r = rng(hashStr(`country${spec.hw}${spec.hd}`));
    const near = emptyGrove();
    const far = emptyGrove();
    const R = spec.size * 0.45;
    const greens = ['#4C7F35', '#5B913C', '#669B42', '#437332', '#70A347', '#548638'].map((c) => new THREE.Color(c));
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const at = (x: number, y: number, z: number, s: number, ry: number, sy = s, tilt = 0) => {
      e.set(tilt, ry, tilt * 0.5);
      q.setFromEuler(e);
      return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, sy, s));
    };
    const n = Math.round(1600 * density);
    // clustered placement: groves and hedgerows
    const reach = Math.min(R, Math.max(spec.hw, spec.hd) + 55);
    const spread = (i: number) => (r() * 2 - 1) * (i % 5 < 3 ? reach : R);
    const spots = Array.from({ length: 44 }, (_, i) => [spread(i), spread(i), 3 + r() * 7, r() > 0.45] as const);
    // field edges near the estate: start x, start z, runs along x?, palms?
    const edge = (half: number) => Math.floor((r() * 2 - 1) * half / FIELD) * FIELD - ((spec.size / 2) % FIELD);
    const rows = Array.from({ length: Math.round(n / 14) }, (_, i) => [edge(i % 5 < 4 ? reach : R), edge(i % 5 < 4 ? reach : R), r() > 0.5 ? 1 : 0, r() > 0.4] as const);
    for (let i = 0; i < n; i++) {
      const row = i % 5 < 2;
      const gv = row ? rows[Math.floor(r() * rows.length)] : spots[Math.floor(r() * spots.length)];
      let x: number;
      let z: number;
      if (row) {
        // evenly along a field edge, with small irregularities
        const along = Math.floor(r() * 9) * (FIELD / 9) + (r() - 0.5) * 0.5;
        const off = (r() - 0.5) * 0.5;
        x = gv[0] + (gv[2] ? along : off);
        z = gv[1] + (gv[2] ? off : along);
      } else {
        const ang = r() * Math.PI * 2;
        const rad = Math.sqrt(r()) * gv[2];
        x = gv[0] + Math.cos(ang) * rad;
        z = gv[1] + Math.sin(ang) * rad;
      }
      if (Math.abs(x) < spec.hw + 4.5 && Math.abs(z) < spec.hd + 4.5) continue;
      if (keepOut?.(x, z)) continue;
      const g = Math.abs(x) < spec.hw + 16 && Math.abs(z) < spec.hd + 16 ? near : far;
      const y = height(x, z);
      const tint = greens[Math.floor(r() * greens.length)].clone();
      if (gv[3]) {
        const s = 2.2 + r() * 1.6;
        const trunk = at(x, y, z, s, r() * 6, s, (r() - 0.5) * 0.12);
        g.palms.push(trunk);
        const tip = new THREE.Vector3(0.12, 1, 0).applyMatrix4(trunk);
        g.fronds.push(at(tip.x, tip.y, tip.z, s * 0.9, r() * 6));
        g.frondColors.push(tint.offsetHSL(-0.01, 0.02, (r() - 0.5) * 0.08 + 0.05));
      } else {
        const s = 0.8 + r() * 1.1;
        g.trunks.push(at(x, y, z, s, r() * 6, s * (1 + r() * 0.4)));
        g.crowns.push(at(x, y + 1.05 * s, z, s * 1.25, r() * 6, s * (0.95 + r() * 0.3)));
        g.crownColors.push(tint.offsetHSL(0, 0, (r() - 0.5) * 0.08 + 0.02));
      }
    }
    return [
      { key: 'near' as const, g: near },
      { key: 'far' as const, g: far },
    ];
  }, [spec, height, density, keepOut]);

  return (
    <group>
      {groves.map(({ key, g }) => (
        <group key={key}>
          <InstancedX matrices={g.trunks} geometry={trunkGeo()} material={BARK} castShadow={key === 'near'} receiveShadow={key === 'near'} />
          <InstancedX matrices={g.crowns} colors={g.crownColors} geometry={crownGeo(0, key)} material={leaves().leaf} castShadow={key === 'near'} receiveShadow={key === 'near'} />
          <InstancedX matrices={g.palms} geometry={palmTrunkGeo(key)} material={PALM_BARK} castShadow={key === 'near'} receiveShadow={key === 'near'} />
          <InstancedX matrices={g.fronds} colors={g.frondColors} geometry={palmCrownGeo(key)} material={leaves().frond} castShadow={key === 'near'} receiveShadow={key === 'near'} />
        </group>
      ))}
    </group>
  );
}

const BLADE = leafMaterial({}, { amp: 0.035, hScale: 1, freq: 2.1 });

interface Blades {
  n: number;
  at: Float32Array;
  tint: Float32Array;
  ball: THREE.Sphere;
}
const fields = new Map<string, Blades>();

/** Dense swaying grass over an area (scene coords). It is scattered once; `clear` leaves out the blades under buildings. */
export function Grass({ inside, clear, bounds, count, height = 0.12, seed = 'grass' }: { inside: (x: number, z: number) => boolean; clear: (x: number, z: number) => boolean; bounds: [number, number, number, number]; count: number; height?: number; seed?: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const all = useMemo(() => {
    const key = `${seed}|${count}|${height}`;
    const kept = fields.get(key);
    if (kept) return kept;
    const r = rng(hashStr(seed));
    const at = new Float32Array(count * 16);
    const tint = new Float32Array(count * 3);
    const [x0, z0, x1, z1] = bounds;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const palette = ['#6C8F38', '#7EA143', '#5D8031', '#8DAA4C', '#A2B45A', '#6F9640'].flatMap((c) => [-0.035, 0, 0.035].map((l) => new THREE.Color(c).offsetHSL(0, 0, l)));
    let n = 0;
    for (let tries = 0; n < count && tries < count * 4; tries++) {
      const x = x0 + r() * (x1 - x0);
      const z = z0 + r() * (z1 - z0);
      if (!inside(x, z)) continue;
      const h = height * (0.55 + r() * 0.9);
      e.set((r() - 0.5) * 0.4, r() * Math.PI * 2, (r() - 0.5) * 0.4);
      m.compose(p.set(x, 0, z), q.setFromEuler(e), s.set(h * 0.9, h, h)).toArray(at, n * 16);
      palette[Math.floor(r() * palette.length)].toArray(tint, n * 3);
      n++;
    }
    const ball = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0) / 2 + height);
    const made: Blades = { n, at, tint, ball };
    fields.set(key, made);
    return made;
  }, [inside, bounds, count, height, seed]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.instanceColor ??= new THREE.InstancedBufferAttribute(new Float32Array(all.n * 3), 3);
    const at = mesh.instanceMatrix.array as Float32Array;
    const tint = mesh.instanceColor.array as Float32Array;
    let n = 0;
    for (let i = 0; i < all.n; i++) {
      const k = i * 16;
      if (clear(all.at[k + 12], all.at[k + 14])) continue;
      at.set(all.at.subarray(k, k + 16), n * 16);
      tint.set(all.tint.subarray(i * 3, i * 3 + 3), n * 3);
      n++;
    }
    mesh.count = n;
    mesh.boundingSphere = all.ball;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }, [all, clear]);

  if (!all.n) return null;
  return <instancedMesh key={all.n} ref={ref} args={[bladeGeo(), BLADE, all.n]} receiveShadow />;
}

/* ═══════════════════ lighting, sky, environment ═══════════════════ */
/** Soft tiling cloud cover (white = cloud). */
export const cloudCover = (() => {
  let t: THREE.DataTexture | null = null;
  return () => {
    if (t) return t;
    const size = 256;
    const r = rng(2024);
    const v = new Float32Array(size * size);
    for (let cells = 4, amp = 1; cells <= 64; cells *= 2, amp *= 0.55) {
      const grid = Array.from({ length: cells * cells }, r);
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const gx = (x / size) * cells;
          const gy = (y / size) * cells;
          const x0 = Math.floor(gx);
          const y0 = Math.floor(gy);
          const fx = (gx - x0) ** 2 * (3 - 2 * (gx - x0));
          const fy = (gy - y0) ** 2 * (3 - 2 * (gy - y0));
          const x1 = (x0 + 1) % cells;
          const y1 = ((y0 + 1) % cells) * cells;
          const a = grid[y0 * cells + x0] + (grid[y0 * cells + x1] - grid[y0 * cells + x0]) * fx;
          const b = grid[y1 + x0] + (grid[y1 + x1] - grid[y1 + x0]) * fx;
          v[y * size + x] += (a + (b - a) * fy) * amp;
        }
    }
    const px = new Uint8Array(size * size);
    for (let i = 0; i < px.length; i++) px[i] = 255 * Math.min(1, Math.max(0, (v[i] - 1.06) / 0.62));
    t = new THREE.DataTexture(px, size, size, THREE.RedFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
})();

/** Sky dome: horizon to zenith, a glow around the sun and slowly drifting clouds. Drawn last, only where nothing covers it. */
function SkyDome({ time }: { time: TimeOfDay }) {
  const T = TIMES[time];
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTop: { value: new THREE.Color(T.zenith) },
          uLow: { value: new THREE.Color(T.fog) },
          uCloud: { value: new THREE.Color(T.cloud) },
          uGlow: { value: new THREE.Color(T.sun) },
          uSun: { value: sunDirection(time) },
          uCover: { value: cloudCover() },
          uTime: WIND.uTime,
        },
        vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
        fragmentShader: `uniform vec3 uTop, uLow, uCloud, uGlow, uSun; uniform sampler2D uCover; uniform float uTime; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0);
          vec3 c = mix(uLow, uTop, pow(h, 0.45) * smoothstep(0.0, 0.12, h));
          float s = max(dot(d, uSun), 0.0);
          c += uGlow * (pow(s, 6.0) * 0.12 + pow(s, 420.0) * 1.6);
          vec2 at = d.xz / (h + 0.16) * 0.09 + vec2(uTime * 0.0009, 0.0);
          float k = texture2D(uCover, at).r * smoothstep(0.015, 0.2, h);
          gl_FragColor = vec4(mix(c, uCloud, k * 0.8), 1.0);
          #include <colorspace_fragment>
        }`,
      }),
    [T, time],
  );
  return (
    <mesh material={material} renderOrder={5} frustumCulled={false} raycast={noPick}>
      <sphereGeometry args={[1, 24, 16]} />
    </mesh>
  );
}

export function SceneLighting({ time, ext, center = [0, 0, 0], quality }: { time: TimeOfDay; ext: number; center?: [number, number, number]; quality: Quality }) {
  const T = TIMES[time];
  const dir = useMemo(() => sunDirection(time), [time]);
  const dist = ext * 2.2 + 30;
  const sunPos = dir.clone().multiplyScalar(dist).add(new THREE.Vector3(...center));
  const half = ext * 0.85 + 4;
  const light = useRef<THREE.DirectionalLight>(null);
  useLayoutEffect(() => {
    FILL.value.set(T.hemiSky).multiplyScalar(0.8).add(new THREE.Color(T.sun).multiplyScalar(0.12));
  }, [T]);
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.set(...center);
    l.target.updateMatrixWorld();
    l.shadow.needsUpdate = true;
  }, [center, time]);
  return (
    <>
      <SkyDome time={time} />
      <fog attach="fog" args={[T.fog, ext * 3.2 + 20, ext * 11 + 160]} />
      <hemisphereLight args={[T.hemiSky, T.hemiGround, T.hemiI]} />
      <directionalLight
        ref={light}
        position={sunPos.toArray()}
        intensity={T.sunI}
        color={T.sun}
        castShadow
        shadow-mapSize={quality === 'cinematic' ? [3072, 3072] : [2048, 2048]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.025}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-near={1}
        shadow-camera-far={dist * 2 + ext * 2}
      />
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
    gl.shadowMap.needsUpdate = true;
  }, [gl, quality, time]);
  return null;
}
