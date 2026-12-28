// Levels of detail for everything: a round lamp needs 3,000 triangles right in front of her and 100 across the street.
// A background worker makes the coarser versions while the game runs. For every shape, each frame, the coarsest one is drawn whose surface is off by about one pixel at that distance.
// Shadows and mirrors have bigger pixels, so they get by with less. What lies outside the picture is not drawn at all.
import * as T from 'three';

const MIN = 160, done = new WeakSet(), jobs = new Map(), ready = [], V = new T.Vector3(), PM = new T.Matrix4(), FR = new T.Frustum();
let work = null, R = null, root = null, eye = null, gl = null, ext = null, next = 0, fr = 0, scanAt = 0; const starts = new Int32Array(4096), counts = new Int32Array(4096);
export const lod = { on: true, px: 1, k: 1, need: 1, made: 0, left: () => jobs.size + ready.length };

/* ---------- what this camera sees, and how big its pixels are ---------- */
let seenBy = null, seenAt = -1; const view = { planes: null, shadow: false, tex: 0, per: 0, min: 0, x: 0, y: 0, z: 0 };
export function look(cam, shadow) {
  const f = R.info.render.frame * 2 + (shadow ? 1 : 0); if (cam === seenBy && f === seenAt) return view; seenBy = cam; seenAt = f;
  view.planes = FR.setFromProjectionMatrix(PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).planes; view.shadow = shadow; const h = R.getRenderTarget()?.height || R.domElement.height, c = shadow ? eye : cam, e = c.matrixWorld.elements; view.x = e[12]; view.y = e[13]; view.z = e[14];
  // metres per pixel at one metre away, and the size of one shadow pixel
  const main = 2 / (eye.projectionMatrix.elements[5] * R.domElement.height); view.per = (shadow ? main * 3.3 : cam.isPerspectiveCamera ? 2 / (Math.abs(cam.projectionMatrix.elements[5]) * h) * (cam === eye ? 1 : 3) : 0) * lod.px * lod.k; view.min = view.per * (shadow ? 2 : cam === eye ? .7 : 4); /* pieces smaller than this are left out */ view.tex = shadow && cam.isOrthographicCamera ? (cam.top - cam.bottom) / cam.zoom / h * .8 : cam.isOrthographicCamera ? (cam.top - cam.bottom) / h : 0; return view;
}
export const hidden = (w, x, y, z, r) => { const P = w.planes; for (let i = 0; i < 6; i++) { const b = P[i].normal; if (b.x * x + b.y * y + b.z * z + P[i].constant < -r) return true; } return false; };
export const speck = (w, x, y, z, r) => r < w.min * (Math.hypot(x - w.x, y - w.y, z - w.z) - r);
export const level = (w, lv, x, y, z, r, s) => { if (!lod.on || lv.length < 2) return lv[0]; const d = Math.max(0, Math.hypot(x - w.x, y - w.y, z - w.z) - r), e = Math.max(d * w.per, w.tex) / s; let i = lv.length - 1; while (i && lv[i].e > e) i--; return lv[i]; };

// the same shape for a second group of copies: it shares every buffer, but has its own hook-up on the graphics card, so the two groups don't keep undoing each other's
export function twin(g) { const t = new T.BufferGeometry(); for (const k in g.attributes) t.setAttribute(k, g.attributes[k]); t.setIndex(g.index); t.groups = g.groups; t.boundingSphere = g.boundingSphere; t.boundingBox = g.boundingBox; t.userData = g.userData; t._base = g; done.add(t); (g._twins ??= []).push(t); if (g._lod) level2(g); return t; }
export const level2 = g => { for (const t of g._twins || []) { for (const k in g.attributes) if (t.attributes[k] !== g.attributes[k]) t.setAttribute(k, g.attributes[k]); t.setIndex(g.index); t.setDrawRange(0, g.drawRange.count); t._lod = g._lod; } };

/* ---------- choosing work ---------- */
const still = a => a && !a.isGLBufferAttribute && !a.isInstancedBufferAttribute && (a.data || a).usage === T.StaticDrawUsage, age = g => { const a = g.attributes.position; return (a.data || a).version; };
const size = g => (g.index || g.attributes.position).count;
function fits(o) {
  const g = o.geometry, m = o.material; if (!o.isMesh || o.isBatchedMesh || o._parts || o.userData.dyn || !g?.attributes.position || !m || Array.isArray(m) || g.groups.length > 1 || g.drawRange.start || g.drawRange.count !== Infinity && g.drawRange.count !== size(g)) return false;
  return size(g) >= MIN * 3 && still(g.attributes.position) && (!g.index || still(g.index)) && (!m._cards || o.isSkinnedMesh) && !m.isShaderMaterial;
}
function send(g, scale, o, ranges) {
  done.add(g); const p = g.attributes.position, n = p.count, cp = (a, z) => { const r = new Float32Array(n * z); for (let i = 0; i < n; i++) for (let k = 0; k < z; k++) r[i * z + k] = a.getComponent(i, k); return r; }, pos = cp(p, 3), N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, mat = o.material;
  const use = [N && [N, 3], U && mat.map && [U, 2], C && mat.vertexColors && [C, 3]].filter(Boolean), na = use.reduce((s, q) => s + q[1], 0) || 1, att = new Float32Array(n * na); let at = 0; for (const [a, z] of use) { for (let i = 0; i < n; i++) for (let k = 0; k < z; k++) att[i * na + at + k] = a.getComponent(i, k); at += z; }
  if (!g.boundingSphere) g.computeBoundingSphere(); const wide = g.boundingSphere.radius * scale, tri = size(g) / 3, cell = !ranges && !o.isInstancedMesh && !o.isSkinnedMesh && wide > 5 && tri > 1500 ? Math.max(5, wide / 5) : 0, id = ++next, index = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
  jobs.set(id, { g, o, ranges, ver: age(g), n: size(g) }); work.postMessage({ id, pos, att, na, index, ranges, scale, size: cell, cards: mat._cards, prune: !(mat.alphaTest > 0) && !o.isSkinnedMesh }, [pos.buffer, att.buffer, index.buffer]);
}
const sizeOf = o => { if (o.isSkinnedMesh) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); o.computeBoundingSphere(); const s = o.boundingSphere, b = o.skeleton.bones[0]; o._ball = b ? [(s.center.clone().applyMatrix4(o.matrixWorld).distanceTo(V.setFromMatrixPosition(b.matrixWorld)) / (o.matrixWorld.getMaxScaleOnAxis() || 1) + s.radius) * 1.15] : null; const k = s.radius / (o.geometry.boundingSphere.radius || 1); o.boundingSphere = null; o._k = k; return k * o.matrixWorld.getMaxScaleOnAxis(); } let s = o.matrixWorld.getMaxScaleOnAxis(); if (o.isInstancedMesh) { o.getMatrixAt(0, PM); s *= PM.getMaxScaleOnAxis(); } return s; };
export function scan() {
  if (!work) return; const l = []; root.traverse(o => { const g = o.geometry; if (!g || done.has(g) || !fits(o)) return; if (o.isInstancedMesh && !o.instanceMatrix.array[0] && !o.instanceMatrix.array[2]) return; done.add(g); l.push(o); });
  l.sort((a, b) => size(b.geometry) - size(a.geometry)); for (const o of l) send(o.geometry, sizeOf(o) || 1, o);
}
// batches already know their parts
export function parts(b) { if (work) { const q = b._parts; send(b.geometry, 1, b, q.parts.map(p => [p.start / 4, p.n])); } }

function apply(a) {
  const j = jobs.get(a.id); jobs.delete(a.id); if (!j || a.fail) { if (a.fail) console.warn('detail levels: ' + a.fail); return; } const { g, o, ranges } = j; if (age(g) !== j.ver || size(g) !== j.n) return;
  lod.made++; if (ranges) { const q = o._parts; ranges.forEach(([s], i) => { const p = q.parts.find(p => p.start === s * 4 && !p.lv); if (p) p.next = a.parts[i].lv; }); for (const p of q.parts) if (p.next) { p.lv = p.next; delete p.next; } g.setIndex(new T.BufferAttribute(a.index, 1)); return; }
  if (a.parts.length === 1 && a.parts[0].lv.length === 1) return; g.setIndex(new T.BufferAttribute(a.index, 1)); g.setDrawRange(0, a.full); g._lod = { ver: j.ver, parts: a.parts, full: a.full }; level2(g);
}

/* ---------- drawing ---------- */
// how close the nearest of many copies is
// where all the copies are together: a ball that is only worked out again when they move
function whole(o) { const a = o.instanceMatrix, n = o.count, q = o._all ??= { v: -1, n: -1, x: 0, y: 0, z: 0, r: 0 }; if (q.v === a.version && q.n === n) return q; q.v = a.version; q.n = n; const A = a.array, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const b = g.boundingSphere, k = b.radius + b.center.length(); for (let i = 0; i < n; i++) { const j = i * 16, s = k * Math.max(Math.hypot(A[j], A[j + 1], A[j + 2]), Math.hypot(A[j + 4], A[j + 5], A[j + 6]), Math.hypot(A[j + 8], A[j + 9], A[j + 10])); for (let e = 0; e < 3; e++) { const v = A[j + 12 + e]; if (v - s < lo[e]) lo[e] = v - s; if (v + s > hi[e]) hi[e] = v + s; } }
  V.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); q.r = Math.hypot(hi[0] - V.x, hi[1] - V.y, hi[2] - V.z) * o.matrixWorld.getMaxScaleOnAxis(); V.applyMatrix4(o.matrixWorld); q.x = V.x; q.y = V.y; q.z = V.z; return q; }
function near(o) { const a = o.instanceMatrix, n = o.count, q = o._near ??= { v: -1, x: 1e9, z: 1e9, d: 0, s: 1 }, x = eye.position.x, y = eye.position.y, z = eye.position.z; if (q.v === a.version && q.n === n && Math.hypot(q.x - x, q.z - z) < .4) return q; q.v = a.version; q.n = n; q.x = x; q.z = z; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const c = g.boundingSphere.center, r = g.boundingSphere.radius, A = a.array, w = o.matrixWorld.elements; let best = 1e18, sc = 0; const own = o.matrixWorld.getMaxScaleOnAxis();
  for (let i = 0; i < n; i++) { const j = i * 16, s = Math.hypot(A[j], A[j + 1], A[j + 2]), X = A[j] * c.x + A[j + 4] * c.y + A[j + 8] * c.z + A[j + 12], Y = A[j + 1] * c.x + A[j + 5] * c.y + A[j + 9] * c.z + A[j + 13], Z = A[j + 2] * c.x + A[j + 6] * c.y + A[j + 10] * c.z + A[j + 14], d = Math.hypot(w[0] * X + w[4] * Y + w[8] * Z + w[12] - x, w[1] * X + w[5] * Y + w[9] * Z + w[13] - y, w[2] * X + w[6] * Y + w[10] * Z + w[14] - z) - r * s * own; if (d < best) best = d; if (s > sc) sc = s; }
  q.d = Math.max(0, best); q.s = sc * own || 1; return q; }

export function start(renderer, scene, camera, warming, off) {
  if (R) return; R = renderer; root = scene; eye = camera; gl = R.getContext(); ext = R.extensions.get('WEBGL_multi_draw');
  if (!off) try { work = new Worker(new URL('./lodwork.js', import.meta.url), { type: 'module' }); work.onmessage = e => ready.push(e.data); work.onerror = e => { console.warn('detail levels are off', e.message || ''); work = null; jobs.clear(); }; } catch { work = null; }
  const draw = R.renderBufferDirect; R.renderBufferDirect = function (cam, sc, g, m, o, group) {
    if (o._only && !warming()) { const s = sc === null || m.isMeshDepthMaterial; if (o._only === 'shadow' ? !s : s || !R.getRenderTarget()?.depthTexture) return; }
    if (!lod.on || warming() || o._parts) return draw.call(this, cam, sc, g, m, o, group); const L = g._lod, shadow = sc === null || !!m.isMeshDepthMaterial;
    if (o.isSkinnedMesh) { if (o._ball === undefined) { if (o.skeleton.bones[0]) sizeOf(o); else o._ball = null; } const w = look(cam, shadow), b = o.skeleton.bones[0]; if (!o._ball || !b) return draw.call(this, cam, sc, g, m, o, group); const e = b.matrixWorld.elements, s = o.matrixWorld.getMaxScaleOnAxis(), r = o._ball[0] * s; if (hidden(w, e[12], e[13], e[14], r)) return; if (!L || L.ver !== age(g)) return draw.call(this, cam, sc, g, m, o, group); return one(this, L, level(w, L.parts[0].lv, e[12], e[13], e[14], r * .5, o._k * s), cam, sc, g, m, o, group, draw); }
    if (o.isInstancedMesh && !m.isShaderMaterial) { const w = look(cam, shadow), q = whole(o); if (q.r > 0 && hidden(w, q.x, q.y, q.z, q.r)) return; if (!w.tex && q.n) { const c = near(o); if (g.boundingSphere.radius * c.s < w.min * c.d * .12) return; } }
    if (g.userData.mix && !shadow) { const f = cam === eye ? lod.need ** -.8 : .35; if (f < .99) { g.drawRange.count = Math.floor(g.userData.mix * f / 3) * 3; draw.call(this, cam, sc, g, m, o, group); g.drawRange.count = Infinity; return; } }
    if (!L || L.ver !== age(g)) return draw.call(this, cam, sc, g, m, o, group); const w = look(cam, shadow);
    if (o.isInstancedMesh) { if (L.parts.length > 1) return draw.call(this, cam, sc, g, m, o, group); const q = near(o), lv = L.parts[0].lv, e = Math.max(q.d * w.per, w.tex) / q.s; let i = lv.length - 1; while (i && lv[i].e > e) i--; return one(this, L, lv[i], cam, sc, g, m, o, group, draw); }
    const M = o.matrixWorld, s = M.getMaxScaleOnAxis(), P = L.parts, all = P.length === 1; let n = 0, end = -1; const big = g.index.array.BYTES_PER_ELEMENT;
    for (const p of P) { V.set(p.c[0], p.c[1], p.c[2]).applyMatrix4(M); const r = p.c[3] * s; if (!all && o.frustumCulled && hidden(w, V.x, V.y, V.z, r) || !w.tex && speck(w, V.x, V.y, V.z, r)) continue; const l = level(w, p.lv, V.x, V.y, V.z, r, s); if (all) return one(this, L, l, cam, sc, g, m, o, group, draw); if (l.s === end) counts[n - 1] += l.n; else { starts[n] = l.s * big; counts[n++] = l.n; } end = l.s + l.n; }
    if (!n) return; g.drawRange.count = 0; draw.call(this, cam, sc, g, m, o, group); g.drawRange.count = L.full; const type = big === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; let t = 0;
    if (ext) ext.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, type, starts, 0, n); else for (let i = 0; i < n; i++) gl.drawElements(gl.TRIANGLES, counts[i], type, starts[i]); for (let i = 0; i < n; i++) t += counts[i]; R.info.render.triangles += t / 3;
  };
}
function one(self, L, l, cam, sc, g, m, o, group, draw) { const d = g.drawRange; d.start = l.s; d.count = l.n; draw.call(self, cam, sc, g, m, o, group); d.start = 0; d.count = L.full; }
// once a frame: put finished levels to use, a few at a time, and look for things that have arrived since
export function tick(now) { fr++; for (let n = 3; n-- && ready.length;) apply(ready.shift()); if (now > scanAt && !jobs.size) { scanAt = now + 3; scan(); } }
