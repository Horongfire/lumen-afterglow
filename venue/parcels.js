/* Venue kit, parcels: one crowd of copies dealt into a mesh per section, so three.js can leave out every stand that is behind the camera.
   Same setMatrixAt / setColorAt as one big InstancedMesh; only the parcels that were touched are sent to the card again. */
import * as THREE from 'three';
export function parcels(geo, mat, keys, spots, { reach = 1.6, shadow = true, into }) {
  const byKey = new Map(), at = [];
  keys.forEach((key, i) => { let p = byKey.get(key); if (!p) byKey.set(key, (p = [])); at[i] = [key, p.length]; p.push(i); });
  const box = new THREE.Box3(), mesh = new Map();
  for (const [key, list] of byKey) {
    const m = new THREE.InstancedMesh(geo, mat, list.length); box.makeEmpty(); list.forEach((i) => box.expandByPoint(spots[i]));
    m.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); m.boundingSphere.radius += reach; m.castShadow = m.receiveShadow = shadow; into.add(m); mesh.set(key, m);
  }
  return {
    meshes: [...mesh.values()],
    setMatrixAt(i, x) { const [key, k] = at[i], m = mesh.get(key); m.setMatrixAt(k, x); m.instanceMatrix.needsUpdate = true; },
    setColorAt(i, c) { const [key, k] = at[i], m = mesh.get(key); m.setColorAt(k, c); m.instanceColor.needsUpdate = true; },
  };
}
