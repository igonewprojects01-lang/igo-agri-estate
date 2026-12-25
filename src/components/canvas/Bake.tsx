import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteTex } from './three-utils';

/**
 * Buildings, fences and gates are written as many small meshes, each a separate draw call.
 * Bake merges every plain, opaque one into at most two meshes with painted-in colours, so a goat
 * shed costs 2 draw calls instead of 45. The originals are taken out of the scene. Glass, water,
 * textured ground and anything that moves (userData.live) stay. Results are shared by id: ten
 * sheds are merged once.
 */
interface Part {
  geometry: THREE.BufferGeometry;
  metal: boolean;
}

const cache = new Map<string, Part[]>();
const MATTE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
const METAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.5 });
/** Average tint of the concrete texture, for parts that lose it when merged */
const CONCRETE = new THREE.Color('#C9C4B8');

function isPlain(o: THREE.Object3D): o is THREE.Mesh {
  const m = o as THREE.Mesh;
  if (!m.isMesh || m.userData.live || Array.isArray(m.material)) return false;
  if ((m as THREE.InstancedMesh).instanceColor) return false;
  const mt = m.material as THREE.MeshStandardMaterial;
  return mt.type === 'MeshStandardMaterial' && !mt.transparent && !mt.normalMap && (!mt.map || mt.map === concreteTex()) && !Object.prototype.hasOwnProperty.call(mt, 'onBeforeCompile');
}

function merge(group: THREE.Group): Part[] {
  group.updateWorldMatrix(true, true);
  const inverse = group.matrixWorld.clone().invert();
  const metal: THREE.BufferGeometry[] = [];
  const matte: THREE.BufferGeometry[] = [];
  const at = new THREE.Matrix4();
  group.traverse((o) => {
    if (!isPlain(o)) return;
    const mt = o.material as THREE.MeshStandardMaterial;
    const color = mt.color.clone();
    if (mt.map) color.multiply(CONCRETE);
    const base = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(base.attributes)) if (name !== 'position' && name !== 'normal') base.deleteAttribute(name);
    const local = inverse.clone().multiply(o.matrixWorld);
    const add = (m: THREE.Matrix4) => {
      const g = base.clone().applyMatrix4(m);
      const paint = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < paint.length; i += 3) color.toArray(paint, i);
      g.setAttribute('color', new THREE.BufferAttribute(paint, 3));
      (mt.metalness > 0.25 ? metal : matte).push(g);
    };
    const inst = o as THREE.InstancedMesh;
    if (inst.isInstancedMesh)
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, at);
        add(local.clone().multiply(at));
      }
    else add(local);
  });
  return [
    { list: metal, metal: true },
    { list: matte, metal: false },
  ]
    .filter((x) => x.list.length)
    .map((x) => ({ geometry: mergeGeometries(x.list)!, metal: x.metal }));
}

export function Bake({ id, children }: { id: string; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const [parts, setParts] = useState<Part[] | null>(() => cache.get(id) ?? null);
  useLayoutEffect(() => {
    if (!group.current) return;
    let made = cache.get(id);
    if (!made) cache.set(id, (made = merge(group.current)));
    const merged: THREE.Object3D[] = [];
    group.current.traverse((o) => {
      if (isPlain(o)) merged.push(o);
      // glass is thin: drawing its back and front in one go avoids two shader switches per frame
      else if ((o as THREE.Mesh).isMesh) ((o as THREE.Mesh).material as THREE.Material).forceSinglePass = true;
    });
    merged.forEach((o) => o.removeFromParent());
    if (made !== parts) setParts(made);
  });
  return (
    <>
      <group ref={group}>{children}</group>
      {parts?.map((p) => <mesh key={String(p.metal)} geometry={p.geometry} material={p.metal ? METAL : MATTE} castShadow receiveShadow dispose={null} />)}
    </>
  );
}
