import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';

/** Scene units per foot (1 unit = 10 ft). */
export const S = 0.1;

/** Set while units grow or move into place, so their shadows keep up. */
export const SHADOWS = { busyUntil: 0 };

/** Says yes once every so many seconds. The 3D clock starts again from zero when a view is paused; that counts as due. */
export function ticker() {
  let last = Infinity;
  return (now: number, every: number) => {
    if (now >= last && now - last < every) return false;
    last = now;
    return true;
  };
}

/** Put on a group so the pointer is not tested against anything inside it. */
export const noPick = () => false;

/** Deterministic PRNG so layouts never flicker between renders. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function hashStr(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function mat(x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  return _m.clone().compose(_p, _q, _s);
}

export function Instanced({ matrices, children, castShadow = true, receiveShadow = true }: { matrices: THREE.Matrix4[]; children: ReactNode; castShadow?: boolean; receiveShadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.count = matrices.length;
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.computeBoundingBox();
  }, [matrices]);
  if (!matrices.length) return null;
  return (
    <instancedMesh key={matrices.length} ref={ref} args={[undefined, undefined, matrices.length]} castShadow={castShadow} receiveShadow={receiveShadow}>
      {children}
    </instancedMesh>
  );
}

const texCache = new Map<string, THREE.CanvasTexture>();

/** Procedural noise texture (grass, soil, gravel, concrete) — no downloads needed. */
export function noiseTexture(key: string, base: string, spots: string[], density = 1400, size = 256, blades = false) {
  const cached = texCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  const r = rng(hashStr(key));
  for (let i = 0; i < density; i++) {
    g.fillStyle = spots[Math.floor(r() * spots.length)];
    g.globalAlpha = 0.25 + r() * 0.5;
    const x = r() * size;
    const y = r() * size;
    if (blades) {
      g.fillRect(x, y, 1, 2 + r() * 4);
    } else {
      const s = 1 + r() * 3;
      g.fillRect(x, y, s, s);
    }
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}

/**
 * Procedural normal map from value noise — gives soil, grass, gravel and concrete
 * real surface relief under the sun instead of flat colour.
 */
export function noiseNormal(key: string, scale = 2.2, size = 256) {
  const ck = `n:${key}`;
  const cached = texCache.get(ck);
  if (cached) return cached;
  const r = rng(hashStr(ck));
  const h = new Float32Array(size * size);
  // a few octaves of random bumps, tileable by wrapping indices
  for (let o = 0, amp = 1, cells = 8; o < 4; o++, amp *= 0.5, cells *= 2) {
    const grid = new Float32Array(cells * cells).map(() => r());
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells;
        const gy = (y / size) * cells;
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const fx = gx - x0;
        const fy = gy - y0;
        const ux = fx * fx * (3 - 2 * fx);
        const uy = fy * fy * (3 - 2 * fy);
        const at = (i: number, j: number) => grid[((j + cells) % cells) * cells + ((i + cells) % cells)];
        const v = at(x0, y0) * (1 - ux) * (1 - uy) + at(x0 + 1, y0) * ux * (1 - uy) + at(x0, y0 + 1) * (1 - ux) * uy + at(x0 + 1, y0 + 1) * ux * uy;
        h[y * size + x] += v * amp;
      }
  }
  for (let i = 0; i < h.length; i++) h[i] += (r() - 0.5) * 0.18; // fine grain
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  const H = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * scale;
      const dy = (H(x, y + 1) - H(x, y - 1)) * scale;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  texCache.set(ck, t);
  return t;
}

export function useRepeatedTexture(tex: THREE.Texture, rx: number, ry: number) {
  return useMemo(() => {
    const t = tex.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    return t;
  }, [tex, rx, ry]);
}

export const grassTex = () => noiseTexture('grass', '#6E8F3C', ['#5B7D30', '#83A44A', '#4E6E2A', '#93B25A', '#6A8A35'], 5200, 256, true);
export const farmTex = () => noiseTexture('farm', '#7E8A4B', ['#6F7B3F', '#8E9A57', '#9A8B5A', '#65733A'], 3500);
export const soilTex = () => noiseTexture('soil', '#7A5A3C', ['#6B4D33', '#8A6847', '#5E432C', '#94734F'], 3000);
export const gravelTex = () => noiseTexture('gravel', '#B7AE9D', ['#9F9686', '#CFC6B4', '#8C8475', '#E0D8C8'], 4200);
export const concreteTex = () => noiseTexture('concrete', '#C9C4B8', ['#B9B3A6', '#D6D1C6', '#ADA89C'], 2200);
