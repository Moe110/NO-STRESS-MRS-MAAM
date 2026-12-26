// Attach hand-made geometry to a scanned skeleton: shapes are modelled around the standing figure, take their bone weights
// from the nearest scanned vertices and are carried back into the bind pose, so they move exactly like the skin beneath them.
import * as T from 'three';

export function sampler(mesh) { // where every vertex is right now, with its weights
  const g = mesh.geometry.attributes, n = g.position.count, v = new T.Vector3(), pos = [], bones = []; for (let i = 0; i < n; i++) { pos.push(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).clone()); bones.push([0, 1, 2, 3].map(k => [g.skinIndex.getComponent(i, k), g.skinWeight.getComponent(i, k)]).filter(b => b[1] > .004)); } return { pos, bones, mesh };
}
export function nearest(samplers, p, k = 4, ok) { const best = []; for (const s of samplers) for (let i = 0; i < s.pos.length; i++) { const d = s.pos[i].distanceToSquared(p); if (best.length === k && d >= best[k - 1][0] || ok && !ok(s.pos[i])) continue; best.push([d, s, i]); best.sort((a, b) => a[0] - b[0]); if (best.length > k) best.pop(); } const m = new Map(); for (const [d, s, i] of best) for (const [b, w] of s.bones[i]) m.set(b, (m.get(b) || 0) + w / (d + 1e-5)); return top4(m); }
export const top4 = m => { const l = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((a, b) => a + b[1], 0) || 1; return l.map(b => [b[0], b[1] / s]); };
// geometry in standing world space + weights per vertex -> skinned mesh beside `like`
export function skinned(geo, weights, like, mat, name) {
  const sk = like.skeleton, M = sk.bones.map((b, i) => new T.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).elements), p = geo.attributes.position, nrm = geo.attributes.normal, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), A = new T.Matrix4(), v = new T.Vector3(), N3 = new T.Matrix3();
  for (let i = 0; i < n; i++) { const e = A.elements; e.fill(0); weights[i].forEach(([b, w], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = w; for (let q = 0; q < 16; q++) e[q] += M[b][q] * w; }); A.invert(); v.fromBufferAttribute(p, i).applyMatrix4(A); p.setXYZ(i, v.x, v.y, v.z); N3.setFromMatrix4(A); v.fromBufferAttribute(nrm, i).applyMatrix3(N3).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); }
  geo.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); const m = new T.SkinnedMesh(geo, mat); m.name = name; m.position.copy(like.position); m.quaternion.copy(like.quaternion); m.scale.copy(like.scale); like.parent.add(m); m.updateMatrixWorld(true); m.bind(sk, like.bindMatrix); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; return m; }
