/* Venue kit, parcels: one crowd of copies dealt into a mesh per section, so three.js can leave out every stand that is behind the camera.
   Same setMatrixAt / setColorAt as one big InstancedMesh; only the parcels that were touched are sent to the card again. */
import * as THREE from 'three';
/* on weak cards a stand far away is made of simpler copies: swapped whole, by distance */
const plain = []; let where = null;
/* whole people are only worth drawing once you are close to them: what has to wait is done on arrival */
let waiting = null;
export const later = (p, fn, d = 60) => { waiting = null; if (!where || !p || where.distanceTo(p) < d) return false; waiting = { p, fn, d }; return true; };
export function tend(eye) { where = eye; if (waiting && eye.distanceTo(waiting.p) < waiting.d) { const { fn } = waiting; waiting = null; fn(); } for (const [m, fine, far, near] of plain) { const g = m.boundingSphere.center.distanceTo(eye) - m.boundingSphere.radius > near ? far : fine; if (m.geometry !== g) m.geometry = g; } }
export function parcels(geo, mat, keys, spots, { reach = 1.6, shadow = true, into, far = null, near = 45 }) {
  const byKey = new Map(), at = [];
  keys.forEach((key, i) => { let p = byKey.get(key); if (!p) byKey.set(key, (p = [])); at[i] = [key, p.length]; p.push(i); });
  const box = new THREE.Box3(), mesh = new Map();
  for (const [key, list] of byKey) {
    const m = new THREE.InstancedMesh(geo, mat, list.length); box.makeEmpty(); list.forEach((i) => box.expandByPoint(spots[i]));
    m.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); m.boundingSphere.radius += reach; m.castShadow = m.receiveShadow = shadow; into.add(m); mesh.set(key, m); if (far) plain.push([m, geo, far, near]);
  }
  return {
    meshes: [...mesh.values()],
    setMatrixAt(i, x) { const [key, k] = at[i], m = mesh.get(key); m.setMatrixAt(k, x); m.instanceMatrix.needsUpdate = true; },
    setColorAt(i, c) { const [key, k] = at[i], m = mesh.get(key); m.setColorAt(k, c); m.instanceColor.needsUpdate = true; },
  };
}
