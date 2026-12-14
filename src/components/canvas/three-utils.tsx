import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';

/** Scene units per foot (1 unit = 10 ft). */
export const S = 0.1;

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
