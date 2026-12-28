// Still things that share a material are drawn together: their shapes are copied into one buffer and sent with a single multi-draw command.
// Nothing changes in the picture. Every part keeps its own object in the scene, so hiding, distance and size rules, shadows and mirrors work as before,
// and a part that moves or changes (a door, a scooter, new clothes) goes back to being drawn by itself.
import * as T from 'three';

const MAX = 4000, groups = [], M4 = new T.Matrix4(), N3 = new T.Matrix3(), v = new T.Vector3(), S = new T.Sphere(), F = new T.Frustum(), PV = new T.Matrix4(), no = () => false, E = [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14];
let root = null, eye = null, gl = null, ext = null, R = null; export const batch = { on: true, groups };

const shown = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === root) return true; } return false; };
const plain = T.Object3D.prototype.onBeforeRender;
function fits(o) {
  const g = o.geometry, m = o.material; if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o._parts || Array.isArray(m) || !(m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial) || m.transparent || m.wireframe || m.displacementMap) return false;
  if (o.onBeforeRender !== plain || o.customDepthMaterial || o.morphTargetInfluences || o.userData.dyn || !g.attributes.position || g.isInstancedBufferGeometry || g.drawRange.start || g.drawRange.count !== Infinity || Object.values(g.attributes).some(a => a.isInterleavedBufferAttribute || a.isGLBufferAttribute || a.usage !== T.StaticDrawUsage)) return false;
  const n = (g.index || g.attributes.position).count; return n > 0 && n / 3 <= MAX && o.matrixWorld.determinant() > 1e-12 && Math.abs(o.matrixWorld.elements[14]) < 1500;
}
const bytes = a => a.normalized && a.array instanceof Uint8Array, layout = g => Object.keys(g.attributes).sort().map(k => k + g.attributes[k].itemSize + (bytes(g.attributes[k]) ? 'b' : 'f')).join();

export function buildBatches(renderer, scene, camera) {
  if (R) return; R = renderer; root = scene; eye = camera; gl = renderer.getContext(); ext = renderer.extensions.get('WEBGL_multi_draw'); scene.updateMatrixWorld(true);
  const by = new Map(); scene.traverse(o => { if (!fits(o)) return; const k = [o.material.uuid, layout(o.geometry), o.receiveShadow, o.renderOrder].join('|'); (by.get(k) || by.set(k, []).get(k)).push(o); });
  const t0 = performance.now();   for (const l of by.values()) if (l.length > 1) join(l);; batch.ms = performance.now() - t0;
  const draw = renderer.renderBufferDirect; renderer.renderBufferDirect = function (cam, sc, geometry, material, object, group) {
    const q = object._parts; if (!q) return draw.call(this, cam, sc, geometry, material, object, group);
    const n = pick(q, cam, sc === null || material.isMeshDepthMaterial); if (!n) return;
    draw.call(this, cam, sc, geometry, material, object, group); // sets everything up, with an empty range
    let t = 0; if (ext) ext.multiDrawElementsWEBGL(gl.TRIANGLES, q.counts, 0, gl.UNSIGNED_INT, q.starts, 0, n); else for (let i = 0; i < n; i++) gl.drawElements(gl.TRIANGLES, q.counts[i], gl.UNSIGNED_INT, q.starts[i]);
    for (let i = 0; i < n; i++) t += q.counts[i]; R.info.render.triangles += t / 3;
  };
}

function join(l) {
  const g0 = l[0].geometry, names = Object.keys(g0.attributes), g = new T.BufferGeometry(); let nv = 0, ni = 0; for (const o of l) { const q = o.geometry; nv += q.attributes.position.count; ni += (q.index || q.attributes.position).count; }
  const out = {}; for (const k of names) { const a = g0.attributes[k]; out[k] = bytes(a) ? new Uint8Array(nv * a.itemSize) : new Float32Array(nv * a.itemSize); }
  const idx = new Uint32Array(ni), q = { parts: [], starts: new Int32Array(l.length), counts: new Int32Array(l.length) }; let bv = 0, bi = 0;
  for (const o of l) {
    const s = o.geometry, c = s.attributes.position.count, mw = o.matrixWorld; N3.getNormalMatrix(mw);
    for (const k of names) { const a = s.attributes[k], z = a.itemSize, d = out[k], raw = bytes(a);
      if (raw) { d.set(a.array.subarray(0, c * z), bv * z); continue; }
      for (let i = 0; i < c; i++) { const p = (bv + i) * z; if (z >= 3 && (k === 'position' || k === 'normal' || k === 'tangent')) { v.fromBufferAttribute(a, i); if (k === 'position') v.applyMatrix4(mw); else if (k === 'normal') v.applyMatrix3(N3).normalize(); else v.transformDirection(mw); d[p] = v.x; d[p + 1] = v.y; d[p + 2] = v.z; if (z > 3) d[p + 3] = a.getW(i); } else for (let j = 0; j < z; j++) d[p + j] = a.getComponent(i, j); } }
    const n = s.index ? s.index.count : c; for (let i = 0; i < n; i++) idx[bi + i] = bv + (s.index ? s.index.getX(i) : i);
    if (!s.boundingSphere) s.computeBoundingSphere(); S.copy(s.boundingSphere).applyMatrix4(mw);
    q.parts.push({ o, g: s, m: o.material, ver: s.attributes.position.version, e: Float64Array.from(E, i => mw.elements[i]), x: S.center.x, y: S.center.y, z: S.center.z, r: S.radius, start: bi * 4, n }); o.layers.test = no; bv += c; bi += n;
  }
  for (const k of names) { const a = g0.attributes[k]; g.setAttribute(k, new T.BufferAttribute(out[k], a.itemSize, bytes(a))); } g.setIndex(new T.BufferAttribute(idx, 1)); g.setDrawRange(0, 0); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e5); g.boundingBox = new T.Box3(new T.Vector3(-1e5, -1e5, -1e5), new T.Vector3(1e5, 1e5, 1e5));
  const m = new T.Mesh(g, l[0].material); m.name = 'batch'; m._parts = q; m.layers.mask = -1; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = l[0].receiveShadow; m.renderOrder = l[0].renderOrder; m.matrixAutoUpdate = false; m.raycast = () => {}; m.userData.whole = true; root.add(m); groups.push(m);
}

// which parts this camera can see, joined into as few ranges as possible
function pick(q, cam, shadow) {
  const mask = shadow ? eye.layers.mask : cam.layers.mask, P = F.setFromProjectionMatrix(PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).planes; let n = 0, end = -1;
  for (const p of q.parts) { const o = p.o; if (!(o.layers.mask & mask) || shadow && !o.castShadow || !shown(o)) continue;
    if (o.frustumCulled) { let out = false; for (let i = 0; i < 6 && !out; i++) { const a = P[i], b = a.normal; out = b.x * p.x + b.y * p.y + b.z * p.z + a.constant < -p.r; } if (out) continue; }
    if (p.start === end) q.counts[n - 1] += p.n; else { q.starts[n] = p.start; q.counts[n++] = p.n; } end = p.start + p.n * 4; }
  return n;
}

const free = p => { delete p.o.layers.test; };
// once a frame, after everything has been placed
export function checkBatches() {
  for (const b of groups) { const q = b._parts, l = q.parts; for (let i = l.length; i--;) { const p = l[i], o = p.o, e = o.matrixWorld.elements, f = p.e; let same = o.geometry === p.g && o.material === p.m && p.g.attributes.position.version === p.ver && !p.m.transparent; for (let j = 0; same && j < 12; j++) same = Math.abs(e[E[j]] - f[j]) < 1e-6; if (!same) { free(p); l.splice(i, 1); } } }
}
