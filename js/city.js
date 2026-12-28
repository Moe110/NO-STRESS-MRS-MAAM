// Random leafy town: a new layout every visit (or a fixed one with ?seed=123).
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { register, scanMat } from './materials.js';
import { scene, gfx, vLight } from './gfx.js';
import { addWater } from './water.js';
import { CAPE, onCape, capeY, capeOk, roadD } from './cape.js';
import { chunks } from './house.js';
import { garY, GAR } from './garplan.js';
import { A, parts, node, prop, scatter, instance, defineKinds } from './assets.js';

const qs = new URLSearchParams(location.search);
export const SEED = +(qs.get('seed') || Math.floor(Math.random() * 1e6)); let st = SEED + 1;
export const R = () => { st |= 0; st = st + 0x6D2B79F5 | 0; let t = Math.imul(st ^ st >>> 15, 1 | st); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rr = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)], chance = p => R() < p;
export const RXs = [-360, -280, -200, -120, -40, 40, 120, 200], RZs = [30, 90, 150, 210, 270, 330, 390];
const HW = 6, SW = 2.4, CURB = .14, X0 = -366, X1 = 206, Z0 = 24, Z1 = 396;
// the coast: a boardwalk beside the last road, a beach that slopes into the bay and a pier with a wide head
export const SEA = { z0: 14, z1: 174, y: -.3, shore: 233 }, PIER = { x0: 213, x1: 272, z: 90, w: 3.2, hx: 243, hw: 14, y: 1.25 };
export const onPier = (x, z, m = 0) => x > PIER.x0 && x < PIER.x1 - m && Math.abs(z - PIER.z) < (x > PIER.hx + m ? PIER.hw : PIER.w) - m, sandY = (x, z) => .1 - .4 * Math.max(0, (x - 214) / 19) ** 1.25 + .035 * Math.sin(x * .7 + z * .23) * Math.sin(z * .41) * Math.min(1, Math.max(0, (x - 214) / 3)) * Math.max(0, 1 - (x - 214) / 22);
export const seaside = (x, z) => z > SEA.z0 && z < SEA.z1 && (onPier(x, z, .35) || x < SEA.shore && Math.abs(z - PIER.z) > PIER.w + .3 || x < 214.4);
// raised places to walk on in town (the rooftop)
export const decks = [], solids = [], deckAt = (x, z, y) => { for (const d of decks) if (y > d.y - 1 && x > d.x1 && x < d.x2 && z > d.z1 && z < d.z2) return d.y; return null; };
// districts: blocks that are always the same, by the middle of the block and its row. The rest is a new mix on every visit
export const PLAN = { '0,0': 'square', '-80,0': 'drive', '80,0': 'lane', '160,0': 'trucks', '0,1': 'park', '80,1': 'mall', '160,1': 'avenue', '80,2': 'towers', '160,2': 'avenue', '-80,1': 'flats' }, SUBURB = -200;
export const LIM = { x0: -374, x: 214, z: 404 };
export { onCape, capeOk };
export const groundY = (x, z) => { if (x > X1 && z > CAPE.z0) return onCape(x, z) ? capeY(x, z) : 0; if (x > X1 && z > SEA.z0 && z < SEA.z1) return x < 214 ? CURB : onPier(x, z) ? CURB + (PIER.y - CURB) * Math.min(1, (x - 214) / 9) : sandY(x, z); if (z < Z0) return garY(x, z); if (z > Z1 || x < X0 || x > X1) return 0; for (const r of RXs) if (Math.abs(x - r) < HW) return 0; for (const r of RZs) if (Math.abs(z - r) < HW) return 0; return CURB; };

/* ---- green mask used for grass blades and the minimap ---- */
const MS = 2, MX = -390, MZ = 12, MW = 740 * MS, MH = 400 * MS; const mask = new Uint8Array(MW * MH).fill(1);
export const paint = (x0, z0, x1, z1, v = 0) => { for (let j = Math.max(0, Math.floor((z0 - MZ) * MS)); j < Math.min(MH, Math.ceil((z1 - MZ) * MS)); j++) for (let i = Math.max(0, Math.floor((x0 - MX) * MS)); i < Math.min(MW, Math.ceil((x1 - MX) * MS)); i++) mask[j * MW + i] = v; };
const disc = (x, z, r) => { for (let a = -r; a <= r; a += .5) for (let b = -r; b <= r; b += .5) if (a * a + b * b < r * r) paint(x + a, z + b, x + a + .5, z + b + .5); };
const green = (x, z) => { const i = Math.floor((x - MX) * MS), j = Math.floor((z - MZ) * MS); return i >= 0 && j >= 0 && i < MW && j < MH && mask[j * MW + i]; };

/* ---- geometry batching: quads per material per block ---- */
class Batch {
  constructor() { this.m = new Map(); }
  get(mat) { let b = this.m.get(mat); if (!b) this.m.set(mat, b = { p: [], n: [], u: [], i: [] }); return b; }
  poly(mat, M, pts, uvs) { const b = this.get(mat), k = b.p.length / 3, v = pts.map(p => p.clone().applyMatrix4(M)), n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize(), s = mat.userData.size || 1; v.forEach((p, j) => { b.p.push(p.x, p.y, p.z); b.n.push(n.x, n.y, n.z); b.u.push(uvs[j][0] / s, uvs[j][1] / s); }); for (let j = 1; j < v.length - 1; j++) b.i.push(k, k + j, k + j + 1); }
  box(mat, M, x, y, z, w, h, d) { const a = [[-1, 0, 0], [1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]], c = V(x, y + h / 2, z), hf = V(w / 2, h / 2, d / 2);
    for (const q of a) { const n = V(...q), up = q[1] ? V(0, 0, -q[1]) : V(0, 1, 0), e = up.clone().cross(n), L = Math.abs(e.dot(hf)), H = Math.abs(up.dot(hf)), o = c.clone().add(n.clone().multiply(hf)); this.poly(mat, M, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(s => o.clone().addScaledVector(e, s[0] * L).addScaledVector(up, s[1] * H)), [[0, 0], [2 * L, 0], [2 * L, 2 * H], [0, 2 * H]]); } }
  flat(mat, x0, z0, x1, z1, y) { this.poly(mat, I, [V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0)], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]]); }
  build(o = {}) { for (const [mat, b] of this.m) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); g.setIndex(b.i); const m = new T.Mesh(g, mat); m.castShadow = !!o.shadow; m.receiveShadow = true; scene.add(m); if (o.far) { g.computeBoundingSphere(); m.userData.far = o.far; m.matrixAutoUpdate = false; chunks.push(m); } } }
}
const V = (x, y, z) => new T.Vector3(x, y, z), I = new T.Matrix4();
const mtx = (x, y, z, ry = 0, s = 1) => new T.Matrix4().makeRotationY(ry).scale(V(s, s, s)).setPosition(x, y, z);

export const outdoors = []; // everything that can be skipped when no window is in view
export function buildCity(colliders) {
  const had = new Set(scene.children);
  defineKinds(); const bld = [], homes = [], lampsAt = [];
  const std = (c, o = {}) => register(new T.MeshStandardMaterial({ color: c, roughness: .7, ...o }));
  const M = {
    road: scanMat('asphalt_02', 3, .022, { macro: .35, color: 0xb8bcc4 }), walk: scanMat('pavement_02', 2.4, .03, { macro: .15 }), grass: scanMat('leafy_grass', 2.6, .05, { macro: .7, color: 0xb2dc86 }), wild: scanMat('aerial_grass_rock', 7, .06, { macro: .6, color: 0xa6cf86, hole: 1 }), cobble: scanMat('cobblestone_floor_04', 2, .06), paver: scanMat('concrete_pavers_03', 2.2, .03),
    trim: std(0xf1eee6, { roughness: .6 }), dark: std(0x2a2c30), mark: std(0xe9e7df, { roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), yel: std(0xe0b23a, { roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    unlit: std(0x14161b, { roughness: .9 }), lit: std(0x2a2620, { emissive: 0xffc987, emissiveIntensity: 0 }), wood: scanMat('wood_planks_grey', 1.8, .02, { color: 0xcbb79c }), plinth: scanMat('rock_wall_17', 2.2, .07),
  };
  const WALLS = [scanMat('brick_wall_10', 2, .035), scanMat('red_brick_03', 2, .035), scanMat('white_stucco', 2.5, .012), scanMat('yellow_plaster', 2.5, .012), scanMat('white_stucco', 2.5, .012, { color: 0xb9cbd0 }), scanMat('white_stucco', 2.5, .012, { color: 0xe3b9a0 }), scanMat('wood_planks_grey', 1.8, .02, { color: 0xffffff }), scanMat('rock_wall_17', 2.2, .07)];
  const ROOFS = [scanMat('clay_roof_tiles_02', 2.2, .06), scanMat('grey_roof_tiles_02', 2.2, .05), scanMat('clay_roof_tiles_02', 2.2, .06, { color: 0xb08a80 })];

  /* ---- facade kit from the scan ---- */
  const kit = n => { return parts(node('facade', n), A.facade.scene).map(p => { if (/glass/.test(p.mat.name)) p.mat = kitGlass; p.mat.side = T.DoubleSide; return p; }); };
  const kitGlass = std(0x10161d, { roughness: .04, metalness: .55, transparent: true, depthWrite: false, opacity: .62 });
  const KIT = { winS: kit('window_centered_small_02'), winL: kit('window_centered_large_02'), door: kit('door_centered_small_01'), wS: kit('wall_window_centered_small_02'), wL: kit('wall_window_centered_large_02'), wD: kit('wall_door_centered_small_01'), wall: kit('wall_standard_standard_01'), crown: kit('crown_standard_standard_01'), corn: kit('cornice_standard_standard_01'), base: kit('base_standard_01') };
  const HOLE = { winS: [.92, .46, 2.14], winL: [1.84, .46, 2.14], door: [1.12, 0, 2.55] }; // width, y0, y1

  /* ---- walls with real openings ---- */
  function wall(B, Q, MM, O, n, W, H, mat, holes, lift) { // holes: [{c, k, y}] c = centre along the wall
    const up = V(0, 1, 0), e = up.clone().cross(n), at = (x, y, z = 0) => O.clone().addScaledVector(e, x).addScaledVector(up, y).addScaledVector(n, z);
    const hs = holes.map(h => { const [w, a, b] = HOLE[h.k]; return { ...h, x0: h.c - w / 2, x1: h.c + w / 2, y0: h.y + a, y1: h.y + b }; });
    const xs = [0, W, ...hs.flatMap(h => [h.x0, h.x1])].sort((a, b) => a - b), ys = [0, H, ...hs.flatMap(h => [h.y0, h.y1])].sort((a, b) => a - b);
    const quad = (m, a, b, c, d, w, h, u = 0, v = 0) => B.poly(m, MM, [a, b, c, d], [[u, v], [u + w, v], [u + w, v + h], [u, v + h]]);
    for (let i = 0; i < xs.length - 1; i++) { if (xs[i + 1] - xs[i] < .01) continue; for (let j = 0; j < ys.length - 1; j++) { if (ys[j + 1] - ys[j] < .01) continue; const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2; if (hs.some(h => cx > h.x0 && cx < h.x1 && cy > h.y0 && cy < h.y1)) continue; quad(mat, at(xs[i], ys[j]), at(xs[i + 1], ys[j]), at(xs[i + 1], ys[j + 1]), at(xs[i], ys[j + 1]), xs[i + 1] - xs[i], ys[j + 1] - ys[j], xs[i], ys[j]); } }
    const ry = Math.atan2(n.x, n.z); for (const h of hs) { const D = -.3, w = h.x1 - h.x0, t = h.y1 - h.y0;
      quad(M.trim, at(h.x0, h.y0), at(h.x0, h.y0, D), at(h.x0, h.y1, D), at(h.x0, h.y1), .3, t); quad(M.trim, at(h.x1, h.y0, D), at(h.x1, h.y0), at(h.x1, h.y1), at(h.x1, h.y1, D), .3, t); quad(M.trim, at(h.x0, h.y1, D), at(h.x1, h.y1, D), at(h.x1, h.y1), at(h.x0, h.y1), w, .3); quad(M.trim, at(h.x0, h.y0), at(h.x1, h.y0), at(h.x1, h.y0, D), at(h.x0, h.y0, D), w, .3);
      quad(chance(.5) ? M.lit : M.unlit, at(h.x0, h.y0, D), at(h.x1, h.y0, D), at(h.x1, h.y1, D), at(h.x0, h.y1, D), w, t);
      const p = at(h.c + 1.5, h.y); Q[h.k].push(MM.clone().multiply(new T.Matrix4().makeRotationY(ry).setPosition(p.x, p.y, p.z))); }
  }
  /* a box volume with windows and a pitched roof; local space, front = +z */
  function volume(B, Q, MM, o) {
    const { x, z, w, d, fl, mat, roof, pitch, door, hip, skip = [] } = o, base = .42, FH = 2.9, H = base + fl * FH, hx = w / 2, hz = d / 2;
    B.box(M.plinth, MM, x, 0, z, w + .14, base, d + .14);
    const side = (n, W, O, id) => { const holes = [], bays = Math.max(1, Math.floor((W - .5) / 2.7)), bw = W / bays, di = id === 'f' && door ? Math.floor(bays / 2) : -1; if (!skip.includes(id)) for (let f = 0; f < fl; f++) for (let b = 0; b < bays; b++) { if (f === 0 && b === di) { holes.push({ c: (b + .5) * bw, k: 'door', y: base }); continue; } if (chance(id === 'f' || id === 'b' ? .1 : .35)) continue; holes.push({ c: (b + .5) * bw, k: bw > 2.9 && chance(.45) ? 'winL' : 'winS', y: base + f * FH }); } wall(B, Q, MM, O, n, W, H, mat, holes); return di >= 0 ? (di + .5) * bw : 0; };
    const dc = side(V(0, 0, 1), w, V(x - hx, 0, z + hz), 'f'); side(V(0, 0, -1), w, V(x + hx, 0, z - hz), 'b'); side(V(1, 0, 0), d, V(x + hx, 0, z + hz), 'r'); side(V(-1, 0, 0), d, V(x - hx, 0, z - hz), 'l');
    // roof: ridge runs along the long side unless told otherwise
    const alongX = o.ridge ? o.ridge === 'x' : w >= d, L = alongX ? w : d, S = alongX ? d : w, RM = MM.clone().multiply(mtx(x, H, z, alongX ? 0 : Math.PI / 2)), ov = .5, hs = S / 2, rh = hs * pitch, sl = Math.hypot(1, pitch), l2 = L / 2, ey = -ov * pitch, hi = hip ? hs : 0, th = .16;
    for (const s of [1, -1]) { const e0 = V(-(l2 + ov) * s, ey + th, (hs + ov) * s), e1 = V((l2 + ov) * s, ey + th, (hs + ov) * s), r1 = V((l2 + ov - (hip ? hs + ov : 0)) * s, rh + th, 0), r0 = V(-(l2 + ov - (hip ? hs + ov : 0)) * s, rh + th, 0), sL = (hs + ov) * sl, w2 = L + 2 * ov, i = hip ? hs + ov : 0;
      B.poly(roof, RM, [e0, e1, r1, r0], [[0, 0], [w2, 0], [w2 - i, sL], [i, sL]]); const dn = p => p.clone().setY(p.y - th); B.poly(M.trim, RM, [dn(e0), dn(e1), e1, e0], [[0, 0], [w2, 0], [w2, th], [0, th]]); B.poly(M.trim, RM, [dn(r0), dn(r1), dn(e1), dn(e0)], [[0, 0], [w2, 0], [w2, sL], [0, sL]]);
      if (hip) { const a = V((l2 + ov) * s, ey + th, (hs + ov) * s), b = V((l2 + ov) * s, ey + th, -(hs + ov) * s), c = V((l2 - hs) * s, rh + th, 0); B.poly(roof, RM, [a, b, c], [[0, 0], [2 * (hs + ov), 0], [hs + ov, sL]]); B.poly(M.trim, RM, [dn(a), dn(b), b, a], [[0, 0], [S, 0], [S, th], [0, th]]); }
      else { B.poly(mat, RM, [V(l2 * s, 0, hs * s), V(l2 * s, 0, -hs * s), V(l2 * s, rh, 0)], [[0, H], [S, H], [hs, H + rh]]); const b0 = V((l2 + ov) * s, ey, (hs + ov) * s), b1 = V((l2 + ov) * s, rh, 0), b2 = V((l2 + ov) * s, ey, -(hs + ov) * s), u = p => p.clone().setY(p.y + th + .06), k = p => p.clone().setY(p.y - .1); B.poly(M.trim, RM, [k(b0), k(b1), u(b1), u(b0)], [[0, 0], [sL, 0], [sL, .3], [0, .3]]); B.poly(M.trim, RM, [k(b1), k(b2), u(b2), u(b1)], [[0, 0], [sL, 0], [sL, .3], [0, .3]]); } }
    if (!hip) B.box(roof, RM, 0, rh + th - .06, 0, L + 2 * ov, .14, .26); else if (L > S) B.box(roof, RM, 0, rh + th - .06, 0, L - S, .14, .26);
    return { H, rh, door: x - hx + dc };
  }
  const solid = (MM, x0, x1, z0, z1, h, block = true) => { const a = V(x0, 0, z0).applyMatrix4(MM), b = V(x1, 0, z1).applyMatrix4(MM), r = { x1: Math.min(a.x, b.x), x2: Math.max(a.x, b.x), z1: Math.min(a.z, b.z), z2: Math.max(a.z, b.z) }; paint(r.x1 - .2, r.z1 - .2, r.x2 + .2, r.z2 + .2); if (block) { colliders.push({ x1: r.x1 - .25, x2: r.x2 + .25, z1: r.z1 - .25, z2: r.z2 + .25 }); bld.push({ ...r, h }); } return r; };
  const P = { bench: [], hyd: [], util: [], ccar: [], pit: [], planter: [] };
  const hedge = (x0, z0, x1, z1) => { const n = Math.hypot(x1 - x0, z1 - z0) / 1.5; for (let i = 0; i <= n; i++) scatter('shrub', x0 + (x1 - x0) * i / n + rr(-.1, .1), CURB - .05, z0 + (z1 - z0) * i / n + rr(-.1, .1), rr(.75, 1.05), rr(0, 6.28), rr(.75, 1.05)); };
  const tree = (x, z, big = 1) => { const f = chance(.3); f ? scatter('fir', x, CURB - .05, z, rr(5.5, 9.5) * big, rr(0, 6.28), rr(.8, 1.15)) : scatter('oak', x, CURB - .05, z, rr(2, 3.3) * big, rr(0, 6.28), rr(.8, 1.2), rr(.9, 1.15)); colliders.push({ x1: x - .5, x2: x + .5, z1: z - .5, z2: z + .5 }); };
  const rock = (x, z, s) => { chance(.2) ? scatter('boulder', x, CURB - .05, z, s * 1.2, rr(0, 6.28), rr(.8, 1.1)) : scatter('rock' + (1 + Math.floor(R() * 6)), x, CURB + .1 * s, z, s, rr(0, 6.28), rr(.8, 1.1)); };
  const flowers = (x, z, w, d, n) => { for (let i = 0; i < n; i++) scatter('flower', x + rr(-w, w) / 2, CURB, z + rr(-d, d) / 2, rr(1.2, 2.1), rr(0, 6.28), rr(.9, 1.2)); };

  /* ---- one random house on a lot; front faces +z in lot space ---- */
  function house(B, Q, cx, cz, lw, ld, ry) {
    const MM = mtx(cx, CURB, cz, ry), w = rr(8.5, Math.min(13, lw - 6.5)), d = rr(7, 9.5), fl = chance(.55) ? 2 : 1, mat = pick(WALLS), roof = pick(ROOFS), hip = chance(.3), pitch = rr(.5, .95), z0 = rr(-3.5, -1.2), garage = chance(.5) && lw - w > 7, ox = garage ? -(lw - w) / 4 + rr(-.3, .3) : rr(-1.5, 1.5);
    const v = volume(B, Q, MM, { x: ox, z: z0, w, d, fl, mat, roof, pitch, door: true, hip }); solid(MM, ox - w / 2, ox + w / 2, z0 - d / 2, z0 + d / 2, v.H + v.rh * .7);
    const front = z0 + d / 2, dx = v.door, B0 = (m, ...a) => B.box(m, MM, ...a);
    if (chance(.5) && w > 9.5) { const ww = rr(3.4, 4.4), sd = dx > ox ? -1 : 1, wx = ox + sd * (w / 2 - ww / 2 - .1), wd = rr(2, 3.4); if (Math.abs(wx - dx) > ww / 2 + .9) { volume(B, Q, MM, { x: wx, z: front + wd / 2 - .02, w: ww, d: wd, fl: chance(.6) ? 1 : fl, mat: chance(.35) ? pick(WALLS) : mat, roof, pitch: Math.min(pitch, .8), ridge: 'z', skip: ['b'] }); solid(MM, wx - ww / 2, wx + ww / 2, front, front + wd, 4); } }
    // porch
    B0(M.paver, dx, 0, front + .8, 2.6, .4, 1.6); B0(M.paver, dx, 0, front + 1.8, 2, .2, .5); solid(MM, dx - 1, dx + 1, front, front + 2, 0, false);
    if (chance(.75)) { for (const s of [-1, 1]) B0(M.trim, dx + s * 1.15, .4, front + 1.45, .14, 2.5, .14); B0(M.trim, dx, 2.9, front + .8, 2.8, .16, 1.75); B0(roof, dx, 3.06, front + .82, 3, .08, 1.9); }
    if (chance(.7)) { const c = MM.clone().multiply(mtx(ox + rr(-.3, .3) * w, 0, z0 - d * .16)); const p = V(0, 0, 0).applyMatrix4(c); const top = v.H + v.rh + .7; B.box(pick([WALLS[0], WALLS[1], WALLS[7]]), c, 0, v.H - .3, 0, .9, top - v.H + .3, .7); B.box(M.trim, c, 0, top, 0, 1.05, .12, .85); if (chance(.6)) gfx.smoke.push({ pos: V(p.x, CURB + top + .1, p.z), r: .3, h: rr(5, 8), dens: rr(1.4, 2.4), phase: R() }); }
    if (garage) { const gx = ox + w / 2 + 2.1, gz = z0 + 1; volume(B, Q, MM, { x: gx, z: gz, w: 4, d: 6, fl: 1, mat, roof, pitch: .5, ridge: 'z', skip: ['f', 'l', 'b'] }); solid(MM, gx - 2, gx + 2, gz - 3, gz + 3, 4.4); B0(M.wood, gx, .1, gz + 3.03, 2.9, 2.4, .1); B0(M.trim, gx, 2.5, gz + 3.03, 3.1, .14, .16);
      const len = ld / 2 - (gz + 3); B0(M.paver, gx, -.1, gz + 3 + len / 2, 3.2, .13, len); solid(MM, gx - 1.6, gx + 1.6, gz + 3, ld / 2, 0, false); if (chance(.45)) { P.ccar.push(MM.clone().multiply(mtx(gx, .03, gz + 6.2, chance(.5) ? 0 : Math.PI))); solid(MM, gx - .9, gx + .9, gz + 4, gz + 8.4, 1.4); } }
    const plen = ld / 2 - front - 2; if (plen > 0) { B0(M.cobble, dx, -.1, front + 2 + plen / 2, 1.5, .125, plen); solid(MM, dx - .75, dx + .75, front + 2, ld / 2, 0, false); }
    // garden
    const W = (x, z) => V(x, 0, z).applyMatrix4(MM), at = (f, x, z, ...a) => { const p = W(x, z); f(p.x, p.z, ...a); };
    for (const s of [-1, 1]) if (chance(.6)) { const a = W(s * (lw / 2 - .7), -ld / 2 + 1), b = W(s * (lw / 2 - .7), ld / 2 - 3); hedge(a.x, a.z, b.x, b.z); }
    for (const s of [-1, 1]) at(flowers, dx + s * 2.4, front + .9, 2, .9, 7); if (chance(.35)) P.planter.push(MM.clone().multiply(mtx(dx + 1.9, 0, front + 1.8)));
    const bz = -ld / 2 + 2.6; for (let i = 0, n = 2 + Math.floor(R() * 3); i < n; i++) at(tree, -lw / 2 + 3 + (lw - 6) * (i + rr(.2, .8)) / n, bz + rr(-.8, .8), rr(.75, 1)); if (chance(.75)) at(tree, (dx > 0 ? -1 : 1) * (lw / 2 - 3), ld / 2 - 4.5, .8);
    for (let i = 0; i < 3; i++) if (chance(.4)) at(rock, rr(-lw / 2 + 2, lw / 2 - 2), bz + rr(1, 3), rr(.3, .6));
    if (chance(.4)) { const y = .85, zf = ld / 2 - .35; for (let x = -lw / 2 + .5; x < lw / 2 - .4; x += .34) { if (Math.abs(x - dx) < 1.1 || (garage && Math.abs(x - (ox + w / 2 + 2.1)) < 1.9)) continue; B0(M.trim, x, 0, zf, .1, y, .04); } }
    if (chance(.22)) { const p = W(lw / 2 - 5, bz + 3); pit(p.x, p.z); }
    homes.push(W(dx, front + 3));
  }
  function pit(x, z, y = CURB) { P.pit.push(mtx(x, y + .18, z)); gfx.smoke.push({ pos: V(x, y + .3, z), r: .34, h: 5, dens: 1.3, fire: true, phase: R() }); gfx.heat.push({ pos: V(x, y + .4, z), r: .9, h: 3.4, k: 1 }); const l = vLight(0xff8a3a, 1.6, 11); l.position.set(x, y + 1, z); colliders.push({ x1: x - .7, x2: x + .7, z1: z - .7, z2: z + .7 }); disc(x, z, 1.1); }

  /* ---- apartment building straight from the scanned kit ---- */
  function flats(B, Q, x, z, nx, nz, fl) {
    const w = nx * 3, d = nz * 3, y = CURB, seg = (n, k, O) => { const e = V(0, 1, 0).cross(n), ry = Math.atan2(n.x, n.z); for (let i = 0; i < k; i++) for (let f = 0; f < fl; f++) { const p = O.clone().addScaledVector(e, (i + 1) * 3), m = mtx(p.x, y + f * 3, p.z, ry), doorway = f === 0 && i === (k >> 1); if (doorway) { Q.wD.push(m); Q.door.push(m); } else { const big = (i + f * 0) % 3 === 1; Q[big ? 'wL' : 'wS'].push(m); Q[big ? 'winL' : 'winS'].push(m); }
      if (f === 0 && !doorway) Q.base.push(m); if (f === 0) Q.corn.push(mtx(p.x, y + 2.8, p.z, ry)); if (f === fl - 1) Q.crown.push(mtx(p.x, y + fl * 3, p.z, ry)); } };
    seg(V(0, 0, 1), nx, V(x - w / 2, 0, z + d / 2)); seg(V(0, 0, -1), nx, V(x + w / 2, 0, z - d / 2)); seg(V(1, 0, 0), nz, V(x + w / 2, 0, z + d / 2)); seg(V(-1, 0, 0), nz, V(x - w / 2, 0, z - d / 2));
    for (let f = 0; f < fl; f++) for (const s of [1, -1]) for (let i = 0; i < nx; i++) B.box(chance(.45) ? M.lit : M.unlit, I, x - w / 2 + i * 3 + 1.5, y + f * 3 + .2, z + s * (d / 2 - .45), 2.8, 2.6, .1); for (let f = 0; f < fl; f++) for (const s of [1, -1]) B.box(M.unlit, I, x + s * (w / 2 - .45), y + f * 3 + .2, z, .1, 2.6, d - 1.2);
    B.box(M.grass, I, x, y + fl * 3 - .1, z, w - .2, .3, d - .2); for (let i = 0; i < 5; i++) scatter('shrub', x + rr(-w, w) * .4, y + fl * 3 + .2, z + rr(-d, d) * .36, rr(.6, .9)); colliders.push({ x1: x - w / 2 - .25, x2: x + w / 2 + .25, z1: z - d / 2 - .25, z2: z + d / 2 + .25 }); bld.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2, h: y + fl * 3 + .8 }); paint(x - w / 2 - .3, z - d / 2 - .3, x + w / 2 + .3, z + d / 2 + .3);
  }

  /* ---- ground, roads ---- */
  { const g = new Batch(); g.flat(M.wild, -700, 14.05, 206, 640, -.06); g.flat(M.wild, 206, 14.05, 213.9, 192, -.06); g.flat(M.wild, 206, 458, 300, 640, -.06); g.flat(M.wild, -700, -330, 213.9, 14.05, -.06); g.flat(M.wild, 213.9, -330, 520, -14, -.06); g.flat(M.grass, X0 - 14, 14.02, X1 + 7.9, Z0, -.03);
    for (const x of RXs) g.flat(M.road, x - HW, Z0, x + HW, Z1, 0); for (const z of RZs) { let a = X0; for (const x of RXs) { if (x - HW > a) g.flat(M.road, a, z - HW, x - HW, z + HW, 0); a = x + HW; } }
    for (const x of RXs) for (let j = 0; j < RZs.length - 1; j++) for (let z = RZs[j] + 11; z < RZs[j + 1] - 10; z += 5) g.flat(M.yel, x - .07, z, x + .07, z + 2.4, .008);
    for (const z of RZs) for (let i = 0; i < RXs.length - 1; i++) for (let x = RXs[i] + 11; x < RXs[i + 1] - 10; x += 5) g.flat(M.yel, x, z - .07, x + 2.4, z + .07, .008);
    for (const x of RXs) for (const z of RZs) for (const s of [-1, 1]) for (let k = -4.6; k <= 4.7; k += 1.15) { if (z + s * 8 > Z0 && z + s * 8 < Z1) g.flat(M.mark, x + k - .3, z + s * 8 - 1.2, x + k + .3, z + s * 8 + 1.2, .008); if (x + s * 8 > X0 && x + s * 8 < X1) g.flat(M.mark, x + s * 8 - 1.2, z + k - .3, x + s * 8 + 1.2, z + k + .3, .008); }
    g.flat(M.cobble, -1.3, 14.4, 1.3, 24, .0); g.flat(M.paver, 3.8, 14.4, 9.2, 24, .0); g.build(); paint(-1.4, 12, 1.4, 24); paint(3.6, 12, 9.4, 24); paint(GAR.x0 - .8, 12, GAR.x1 + .8, 18); paint(GAR.cx - GAR.door - .4, 12, GAR.cx + GAR.door + .4, 24); paint(X0 - 20, 12, 230, 14.6); }
  for (const x of RXs) paint(x - HW, Z0, x + HW, Z1); for (const z of RZs) paint(X0, z - HW, X1, z + HW); paint(X1 - .2, 12, 350, 196); for (let x = 206; x < 350; x += 1) for (let z = 196; z < 412; z += 1) if (roadD(x, z) < 6.2 || capeY(x, z) < -.2 || capeY(x, z) > 1 && !capeOk(x, z)) paint(x, z, x + 1, z + 1);

  /* ---- blocks ---- */
  let fount = null; const parks = [], stats = { houses: 0, parks: 0, woods: 0, flats: 0 };
  for (let i = 0; i < RXs.length - 1; i++) for (let j = 0; j < RZs.length - 1; j++) {
    const x0 = RXs[i] + HW, x1 = RXs[i + 1] - HW, z0 = RZs[j] + HW, z1 = RZs[j + 1] - HW, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, B = new Batch(), G = new Batch(), Q = Object.fromEntries(Object.keys(KIT).map(k => [k, []]));
    const a0 = x0 + SW, a1 = x1 - SW, b0 = z0 + SW, b1 = z1 - SW; // sidewalk ring with kerb
    G.flat(M.walk, x0, z0, x1, b0, CURB); G.flat(M.walk, x0, b1, x1, z1, CURB); G.flat(M.walk, x0, b0, a0, b1, CURB); G.flat(M.walk, a1, b0, x1, b1, CURB); G.flat(M.grass, a0, b0, a1, b1, CURB - .015);
    for (const [p, q] of [[V(x0, 0, z1), V(x1, 0, z1)], [V(x1, 0, z0), V(x0, 0, z0)], [V(x1, 0, z1), V(x1, 0, z0)], [V(x0, 0, z0), V(x0, 0, z1)]]) { const l = p.distanceTo(q), u = V(0, CURB, 0); G.poly(M.paver, I, [p, q, q.clone().add(u), p.clone().add(u)], [[0, 0], [l, 0], [l, .14], [0, .14]]); }
    paint(x0, z0, x1, b0); paint(x0, b1, x1, z1); paint(x0, z0, a0, z1); paint(a1, z0, x1, z1);
    // street trees and lamps on the verge
    const kind = PLAN[cx + ',' + j] || '', own = kind && kind !== 'square' && kind !== 'flats', sub = cx < SUBURB;
    if (!own || kind === 'lane') for (let x = a0 + 5; x < a1 - 3; x += 13) for (const z of [b0 + .9, b1 - .9]) if (chance(.7)) tree(x + rr(-1, 1), z, .8); for (let x = x0 + 9; x < x1 - 4; x += 25) for (const [z, r] of [[z0 + .5, 0], [z1 - .5, 0]]) lampsAt.push([x, z, r]);
    if (chance(.5)) P.hyd.push(mtx(x0 + 1.1, CURB, z0 + rr(8, 30))); if (chance(.5)) P.util.push(mtx(x1 - 2, CURB, z0 + rr(8, 30), Math.PI / 2));
    const first = kind === 'square', r = first || own ? 0 : kind === 'flats' ? .5 : sub ? (i === 0 && j === 2 ? .1 : .55 + R() * .45) : R(), clear = [];
    const free = (x, z, m = 1) => clear.every(c => Math.hypot(x - c[0], z - c[1]) > c[2] + m) && green(x, z) && green(x + m, z) && green(x - m, z) && green(x, z + m) && green(x, z - m);
    const sprinkle = (n, m, f) => { for (let k = 0, t = 0; k < n && t < n * 6; t++) { const x = rr(a0 + 2, a1 - 2), z = rr(b0 + 2, b1 - 2); if (free(x, z, m)) { f(x, z); k++; } } };
    if (own) { if (kind !== 'park') { G.flat(kind === 'drive' || kind === 'trucks' ? M.road : M.paver, a0, b0, a1, b1, CURB); paint(a0, b0, a1, b1); } }
    else if (r < .34) { stats.parks++; parks.push([cx, cz]);
      const px = first ? 0 : cx + rr(-12, 12), pz = first ? cz : cz + rr(-6, 6); // paths
      if (first) { G.flat(M.cobble, -1.6, b0, 1.6, b1, CURB); G.flat(M.cobble, a0, pz - 1.6, -1.6, pz + 1.6, CURB); G.flat(M.cobble, 1.6, pz - 1.6, a1, pz + 1.6, CURB); paint(-1.7, b0, 1.7, b1); paint(a0, pz - 1.7, a1, pz + 1.7);
        const ring = new T.Mesh(new T.LatheGeometry([[3.1, 0], [3.3, 0], [3.3, .62], [2.9, .62], [2.9, .1]].map(p => new T.Vector2(...p)), 40), M.paver); ring.position.set(0, CURB, pz); ring.castShadow = ring.receiveShadow = true; scene.add(ring); const uv = ring.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 9, uv.getY(k));
        const col = new T.Mesh(new T.LatheGeometry([[.001, 0], [.5, 0], [.28, 1.1], [.9, 1.5], [.85, 1.6], [.001, 1.45]].map(p => new T.Vector2(...p)), 28), std(0xc9c4b8)); col.position.set(0, CURB, pz); col.castShadow = true; scene.add(col); disc(0, pz, 5.4); addWater({ x: 0, z: pz, y: CURB + .5, w: 5.9, d: 5.9, round: true, color: 0x0d5f70, jets: [[1.2, pz], [-1.2, pz], [0, pz + 1.2], [0, pz - 1.2]] }); colliders.push({ x1: -3.4, x2: 3.4, z1: pz - 3.4, z2: pz + 3.4 }); clear.push([0, pz, 6], [18, 52, 11.5]); for (let k = 0; k < 6; k++) clear.push([-28 + k * 5, 60, 7.5]); for (const k of [10, 17, 24, 30]) clear.push([k, 66, 7]); G.flat(M.paver, 9, 46.2, 27, pz - 1.6, CURB); paint(8.8, 46, 27.2, pz - 1.6); fount = { x: 0, z: pz };
        for (const s of [-1, 1]) { P.bench.push(mtx(s * 6.5, CURB, pz + 2.6, Math.PI)); P.bench.push(mtx(s * 6.5, CURB, pz - 2.6, 0)); } }
      else { const rx = rr(4, 7), hz = cz + (pz > cz ? -1 : 1) * rr(8, 11); G.flat(M.cobble, a0, hz - 1.1, a1, hz + 1.1, CURB); paint(a0, hz - 1.2, a1, hz + 1.2); if (chance(.75)) { const w = rx * 2; addWater({ x: px, z: pz, y: CURB + .02, w, d: w, round: true, color: 0x1c4a3a }); disc(px, pz, rx + .3); clear.push([px, pz, rx + 1]); colliders.push({ x1: px - rx * .8, x2: px + rx * .8, z1: pz - rx * .8, z2: pz + rx * .8 }); for (let k = 0; k < 26; k++) { const a = k / 26 * 6.283; rock(px + Math.cos(a) * (rx + rr(-.1, .4)), pz + Math.sin(a) * (rx + rr(-.1, .4)), rr(.35, .75)); } } for (let k = 0; k < 3; k++) P.bench.push(mtx(cx - 20 + k * 20, CURB, hz + 1.9, Math.PI)); }
      sprinkle(first ? 20 : 26, 1.2, (x, z) => { tree(x, z, 1.05); clear.push([x, z, 1.8]); }); sprinkle(12, .8, (x, z) => scatter('shrub', x, CURB - .05, z, rr(.8, 1.3))); sprinkle(7, 1, (x, z) => rock(x, z, rr(.5, 1.2))); for (let k = 0; k < 5; k++) sprinkle(1, 1.5, (x, z) => flowers(x, z, 3, 3, 16)); }
    else if (r < .45) { stats.woods++; sprinkle(46, 1, (x, z) => { tree(x, z, 1.15); clear.push([x, z, 1.6]); }); sprinkle(24, .6, (x, z) => scatter('shrub', x, CURB - .05, z, rr(.8, 1.4))); sprinkle(14, .8, (x, z) => rock(x, z, rr(.6, 1.6))); if (chance(.6)) sprinkle(1, 2.5, (x, z) => pit(x, z)); }
    else if (r < .53) { stats.flats++; const n = 6 + Math.floor(R() * 3); flats(B, Q, cx - 17 + rr(-2, 2), cz + rr(-6, 6), n, 4, 3 + Math.floor(R() * 3)); flats(B, Q, cx + 17 + rr(-2, 2), cz + rr(-6, 6), n - 1, 4, 3 + Math.floor(R() * 2)); sprinkle(18, 1.6, (x, z) => { tree(x, z); clear.push([x, z, 1.5]); }); sprinkle(20, .8, (x, z) => scatter('shrub', x, CURB - .05, z, rr(.8, 1.2))); sprinkle(4, 1.2, (x, z) => P.bench.push(mtx(x, CURB, z, rr(0, 6.28)))); sprinkle(4, 1.5, (x, z) => flowers(x, z, 3, 2, 14)); }
    else for (const s of [1, -1]) { const ld = (b1 - b0) / 2, zc = s > 0 ? b1 - ld / 2 : b0 + ld / 2, n = chance(.4) ? 2 : 3; let x = a0; const ws = Array.from({ length: n }, () => rr(.85, 1.15)), sum = ws.reduce((a, b) => a + b); for (const f of ws) { const lw = (a1 - a0) * f / sum, c = x + lw / 2; x += lw; if (chance(.17)) { for (let k = 0; k < 5; k++) tree(c + rr(-lw, lw) * .4, zc + rr(-ld, ld) * .38, rr(.8, 1.1)); flowers(c, zc, 5, 5, 20); for (let k = 0; k < 4; k++) rock(c + rr(-lw, lw) * .4, zc + rr(-ld, ld) * .4, rr(.4, .9)); continue; } stats.houses++; house(B, Q, c, zc, lw, ld, s > 0 ? 0 : Math.PI); } }
    G.build({ far: 3 }); B.build({ shadow: true, far: 2 }); for (const k in KIT) instance(KIT[k], Q[k], { face: /^win|door|corn/.test(k) });
  }
  /* ---- forest belt and Arwa's front yard ---- */
  for (let k = 0; k < 1150; k++) { const s = R(); let x, z, y = -.1; if (s < .3) { x = -rr(378, 500); z = rr(-60, 420); } else if (s < .55) { x = rr(214, 340); z = rr(196, 440); y = capeY(x, z) - .1; if (y < .1 || roadD(x, z) < 10 || !capeOk(x, z) && y > 1 && z < 392) continue; if (capeOk(x, z)) { if (chance(.45)) continue; colliders.push({ x1: x - .5, x2: x + .5, z1: z - .5, z2: z + .5 }); } } else if (s < .62) { x = rr(218, 330); z = -rr(24, 90); } else if (s < .88) { x = rr(-500, 206); z = rr(410, 500); } else { x = rr(-380, 220); z = -rr(22, 90); } const f = chance(.45); scatter(f ? 'fir' : 'oak', x, y, z, f ? rr(7, 13) : rr(2.6, 4.4), rr(0, 6.28), rr(.75, 1.1)); }
  for (const [x, z] of [[30, 20], [-31, 20], [-40, 18], [41, 18.5]]) tree(x, z, .85); hedge(-46, 15.4, -28, 15.4); hedge(-20.5, 15.4, -14.5, 15.4); hedge(28, 15.4, 46, 15.4); rock(11.5, 20.5, .5); pit(-18.5, 20, 0);
  /* ---- props ---- */
  const lampP = parts(A.street_lamp_01.scene).map(p => (/glass/.test(p.mat.name) ? { ...p, mat: std(0xfff3d6, { transparent: true, opacity: .35 }) } : p)), lampGlow = std(0xfff1cc, { emissive: 0xffc56b, emissiveIntensity: 0 }); lampP.forEach(p => { if (/bulb/.test(p.mat.name)) p.mat = lampGlow; });
  for (let c = -360; c < 260; c += 80) { const s = lampsAt.filter(l => Math.floor((l[0] + 200) / 80) * 80 - 200 === c); instance(lampP, s.map(l => mtx(l[0], CURB, l[1], l[2], 1.25))); } lampsAt.push([-3, 23.2, 0], [11, 23.2, 0]); instance(lampP, lampsAt.slice(-2).map(l => mtx(l[0], 0, l[1], 0, 1.25))); lampsAt.forEach(l => { const v = vLight(0xffc27a, 5, 17); v.position.set(l[0], 4.2, l[1]); v.nightOnly = true; });
  const seat = prop('modular_street_seating', ['legs_double', 'legs_single', 'seat', 'seat_back', 'back_support_r', 'back_support_l', 'crossbar', 'arm_rest_01']); seat.forEach(p => p.geo.translate(1.16, 0, 0)); instance(seat, P.bench); P.bench.forEach(m => { const p = new T.Vector3().setFromMatrixPosition(m); colliders.push({ x1: p.x - .9, x2: p.x + .9, z1: p.z - .4, z2: p.z + .4 }); });
  { const h = prop('fire_hydrant'); h.forEach(p => p.geo.translate(.3, 0, 0)); instance(h, P.hyd); } instance(prop('utility_box_01'), P.util); instance(prop('covered_car'), P.ccar); instance(prop('stone_fire_pit'), P.pit); instance(prop('planter_box_01'), P.planter);

  /* ---- grass blades that follow the viewer ---- */
  const bg = []; for (let k = 0; k < 7; k++) { const a = k * 2.4, h = .16 + (k % 3) * .05, w = .011, l = .05 + (k % 2) * .05, x = Math.cos(a) * .09 * (k % 4) / 2, z = Math.sin(a) * .09 * (k % 4) / 2, dx = Math.cos(a), dz = Math.sin(a), g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([x - dz * w, 0, z + dx * w, x + dz * w, 0, z - dx * w, x + dx * l * .4 + dz * w * .7, h * .6, z + dz * l * .4 - dx * w * .7, x + dx * l * .4 - dz * w * .7, h * .6, z + dz * l * .4 + dx * w * .7, x + dx * l, h, z + dz * l], 3)); g.setAttribute('normal', new T.Float32BufferAttribute(Array(5).fill([dx * .35, .93, dz * .35]).flat(), 3)); g.setAttribute('color', new T.Float32BufferAttribute([.32, .4, .16, .32, .4, .16, .75, .95, .4, .75, .95, .4, 1.1, 1.25, .6], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]); bg.push(g); }
  const NG = 15000, blades = new T.InstancedMesh(mergeGeometries(bg), register(new T.MeshStandardMaterial({ color: 0x8fae52, roughness: .75, side: T.DoubleSide, vertexColors: true }), { leaf: true }), NG); blades.frustumCulled = false; blades.receiveShadow = true; blades.count = 0; blades._only = 'main'; scene.add(blades); const tufts = new T.InstancedMesh(mergeGeometries([0, 3].map(k => { const g = bg[k].clone(), p = g.attributes.position; for (let i = 0; i < 4; i++) { const a = i & 1 ? i - 1 : i + 1, mx = (p.getX(i) + p.getX(a)) / 2, mz = (p.getZ(i) + p.getZ(a)) / 2; if (i & 1) continue; const dx = (p.getX(i) - mx) * 2.2, dz = (p.getZ(i) - mz) * 2.2; p.setXYZ(i, mx + dx, p.getY(i), mz + dz); p.setXYZ(a, mx - dx, p.getY(a), mz - dz); } return g; })), blades.material, NG); tufts.frustumCulled = false; tufts.receiveShadow = true; tufts.count = 0; tufts._only = 'main'; scene.add(tufts); // two broad blades instead of seven beyond a few metres
   let gx = 1e9, gz = 1e9; const gm = new T.Matrix4(), h2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const mow = (x, z) => { if (Math.hypot(x - gx, z - gz) < 3) return; gx = x; gz = z; let n = 0, m = 0; const D = .3, r = 19, X = Math.round(x / D), Z = Math.round(z / D), k = Math.ceil(r / D); if (z > -6) for (let a = -k; a <= k && m < NG; a++) for (let b = -k; b <= k && n < NG; b++) { const d = Math.hypot(a, b) * D; if (d > r) continue; const i = X + a, j = Z + b, h = h2(i, j); if (h < d / r * .95 - .12) continue; const px = (i + h2(j, i)) * D, pz = (j + h) * D; if (!green(px, pz)) continue; const s = (.75 + h * .8) * (1 - .45 * d / r), t = h * 40, c = Math.cos(t) * s, q = Math.sin(t) * s; gm.set(c, 0, q, px, 0, s, 0, groundY(px, pz) - .02, -q, 0, c, pz, 0, 0, 0, 1); if (d < 5.5) blades.setMatrixAt(n++, gm); else tufts.setMatrixAt(m++, gm); } for (const [b, c] of [[blades, n], [tufts, m]]) { b.count = c; b.visible = c > 0; b.instanceMatrix.clearUpdateRanges(); b.instanceMatrix.addUpdateRange(0, c * 16); b.instanceMatrix.needsUpdate = true; } };

  const update = () => { M.lit.emissiveIntensity = gfx.dark ? 2.2 : 0; lampGlow.emissiveIntensity = gfx.dark ? 14 : 0; };
  // minimap picture of the greenery and roofs
  const map = document.createElement('canvas'); map.width = MW / 2; map.height = MH / 2; { const c = map.getContext('2d'), im = c.createImageData(map.width, map.height); for (let j = 0; j < map.height; j++) for (let i = 0; i < map.width; i++) { const g = mask[j * 2 * MW + i * 2], k = (j * map.width + i) * 4; im.data.set(g ? [70, 122, 58, 255] : [168, 170, 174, 255], k); } c.putImageData(im, 0, 0); c.fillStyle = '#c9b29a'; for (const b of bld) c.fillRect(b.x1 - MX, b.z1 - MZ, b.x2 - b.x1, b.z2 - b.z1); }
  scene.children.forEach(o => { if (!had.has(o) && !o.isLight) outdoors.push(o); });
  return { mow, tree, hedge, flowers, bench: P.bench, bld, fount, update, mats: M, map, mapX: MX, mapZ: MZ, stats, parks, homes };
}
