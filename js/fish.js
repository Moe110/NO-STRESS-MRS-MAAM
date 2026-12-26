// Fish: the species that swim off the pier, how they look, and a school that keeps itself inside a tank or a bay.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { register } from './materials.js';
import { R, pick } from './kit.js';

// id, name, body and stripe colours, length in metres, height, coins, how rare (higher is rarer), stripe count
export const FISH = [
  ['sardine', 'Silver sardine', 0x9fb4c4, 0x4f6f86, .2, .5, 3, 1, 0], ['bream', 'Sea bream', 0xc9b9a4, 0x8a6a5a, .26, .85, 5, 1.4, 2], ['clown', 'Clownfish', 0xf27a1f, 0xfbf6ee, .17, .85, 8, 2, 3], ['tang', 'Blue tang', 0x2358d8, 0xf5d02e, .22, 1, 10, 2.4, 1],
  ['angel', 'Angelfish', 0xf6e07a, 0x2c2a35, .2, 1.5, 12, 3, 3], ['rose', 'Rose snapper', 0xe8808c, 0xf8d3cf, .28, .8, 12, 3, 0], ['mint', 'Mint parrotfish', 0x4fc9ae, 0xf08fb0, .3, .85, 15, 4, 2], ['lilac', 'Lilac dottyback', 0x9a5fd0, 0xf6d64a, .18, .8, 18, 5, 1], ['gold', 'Golden wish fish', 0xf4c13a, 0xfff1b8, .24, 1, 60, 14, 0],
].map(a => ({ id: a[0], n: a[1], c: a[2], c2: a[3], s: a[4], h: a[5], p: a[6], rare: a[7], bands: a[8] }));
export const fishOf = id => FISH.find(f => f.id === id) || FISH[0];
let mat; const geos = {};
export function fishGeo(id) { if (geos[id]) return geos[id]; const f = fishOf(id), A = new T.Color(f.c), B = new T.Color(f.c2), W = new T.Color(0xf4f1ea), L = f.s, H = L * .36 * f.h, tint = (g, fn) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), q = new T.Color(); for (let i = 0; i < p.count; i++) { fn(q, p.getX(i) / L, p.getY(i) / H); q.toArray(c, i * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
  const b = new T.SphereGeometry(.5, 20, 12), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = x < 0 ? 1 - (x * 2) ** 2 * .35 : 1; p.setXYZ(i, x * L, p.getY(i) * H * 1.25 * k, p.getZ(i) * L * .2 * k); } b.computeVertexNormals();
  const fin = pts => { const s = new T.Shape(pts.map(q => new T.Vector2(q[0] * L, q[1] * H))), g = new T.ExtrudeGeometry(s, { depth: .004, bevelEnabled: false }); g.translate(0, 0, -.002); return g; };
  const band = (q, x, y) => { q.copy(A).lerp(W, Math.max(0, -y - .25) * .7); if (f.bands && Math.abs(((x + .5) * (f.bands + .5)) % 1 - .5) < .13) q.copy(B); };
  const eye = s => { const g = new T.SphereGeometry(L * .035, 8, 6); g.translate(L * .34, H * .12, s * L * .062); return tint(g, q => q.setHex(0x0a0a0c)); };
  return geos[id] = mergeGeometries([tint(b, band), tint(fin([[-.44, 0], [-.74, .62], [-.64, 0], [-.74, -.62]]), q => q.copy(f.bands === 1 ? B : A)), tint(fin([[.12, .45], [-.1, 1.05], [-.34, .3]]), q => q.copy(A).multiplyScalar(.8)), tint(fin([[.02, -.45], [-.16, -.95], [-.3, -.3]]), q => q.copy(A).multiplyScalar(.8)), eye(1), eye(-1)]); }
export const fishMat = () => mat ??= register(new T.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .25 }));
export const fishMesh = (id, k = 1) => { const m = new T.Mesh(fishGeo(id), fishMat()); m.scale.setScalar(k); return m; };
// a school inside the box b = {x, y, z, w, h, d}
export function school(b, parent, k = 1) { const g = new T.Group(), list = []; parent.add(g); const pt = () => [b.x + (R() - .5) * b.w, b.y + (R() - .5) * b.h, b.z + (R() - .5) * b.d]; let food = 0;
  return { g, get n() { return list.length; }, set(ids) { while (list.length) g.remove(list.pop().m); for (const id of ids) this.add(id); }, add(id) { const m = fishMesh(id, k), s = pt(); m.position.set(...s); g.add(m); list.push({ m, t: pt(), v: .15, h: R() * 6, ph: R() * 6, w: 0 }); }, feed() { food = 6; for (const f of list) f.w = 0; },
    update(dt, t) { if (!g.visible) return; food = Math.max(0, food - dt); for (const f of list) { const p = f.m.position, dx = f.t[0] - p.x, dy = f.t[1] - p.y, dz = f.t[2] - p.z, d = Math.hypot(dx, dy, dz); if (d < .14 || (f.w += dt) > 9) { f.w = 0; f.t = pt(); if (food) f.t[1] = b.y + b.h * (.36 + R() * .12); } const go = food ? .55 : .2; f.v += (go - f.v) * dt * 1.5; const a = Math.atan2(-dz, dx); f.h += Math.atan2(Math.sin(a - f.h), Math.cos(a - f.h)) * Math.min(1, dt * 2.4); const s = f.v * dt; p.x += Math.cos(f.h) * s; p.z -= Math.sin(f.h) * s; p.y += Math.max(-.12, Math.min(.12, dy)) * dt * 1.2; p.x = Math.max(b.x - b.w / 2, Math.min(b.x + b.w / 2, p.x)); p.z = Math.max(b.z - b.d / 2, Math.min(b.z + b.d / 2, p.z)); f.m.rotation.set(0, f.h + Math.sin(t * (6 + f.v * 20) + f.ph) * .16, Math.max(-.3, Math.min(.3, dy * .6))); } } }; }
export function catchOne(luck = 1) { const w = FISH.map(f => 1 / Math.pow(f.rare, 1.25 / luck)); let s = w.reduce((a, b) => a + b) * R(); for (let i = 0; i < w.length; i++) if ((s -= w[i]) <= 0) return FISH[i]; return pick(FISH); }
