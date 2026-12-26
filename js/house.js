// The inside of the house: scanned furniture and clutter, a skylight roof, baked light probes + floor lightmap,
// a per-room reflection probe and static batching. Everything that never moves ends up in a handful of draw calls.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, camera, renderer, gfx, FX } from './gfx.js';
import { register, scanned, U, HOUSE, POOL, QUAL } from './materials.js';
import { A, TEX, bake } from './assets.js';
import { mirror } from './water.js';

const PI = Math.PI, m4 = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3();
export const roomProps = {}; // scanned decoration of the mansion rooms, shown and hidden from mansion.js
export const ROOMS = [ // name, x0, z0, x1, z1, skylights [x, z, w, d]
  ['bedroom', -10, -7, -3, 0, [[-6.4, -4.6, 1.5, 2.6]]], ['hall', -3, -7, 3, 0, [[0, -3.4, 1.6, 3.2]]], ['kitchen', 3, -7, 10, 0, [[6.4, -4.6, 3, 1.6]]], ['living', -10, 0, 10, 7, [[-5.6, 1.6, 3.4, 1.6], [4.6, 2, 3.4, 1.6]]], ['bath', -10, 7, -3, 14, [[-7, 9.6, 1.6, 1.6]]], ['fun', -3, 7, 10, 14, [[1, 9.4, 1.6, 2.6], [6.6, 9.4, 1.6, 2.6]]],
  ['cinema', 10, -7, 24, 4, [[12.6, 1.6, 1.5, 1.5]]], ['library', 24, -7, 36, 4, [[27, -2, 1.7, 3], [33, -2, 1.7, 3]]], ['spa', 36, -7, 46, 4, [[39.2, -2.6, 2.6, 2.6]]], ['pool', 10, 4, 46, 14, [[17, 7.4, 3.4, 2.4], [22.5, 7.4, 3.4, 2.4], [28, 7.4, 3.4, 2.4], [33.5, 7.4, 3.4, 2.4], [39, 7.4, 3.4, 2.4]]],
  ['guest', -24, -7, -10, 4, [[-19.6, -2.4, 2.4, 1.8], [-14, -2.4, 2.4, 1.8]]], ['studio', -36, -7, -24, 4, [[-33, -1.6, 2.2, 3.2], [-27.4, -1.6, 2.2, 3.2]]], ['dressing', -46, -7, -36, 4, [[-41, -1.6, 3.6, 2.4]]], ['games', -46, 4, -10, 14, [[-40, 8, 2.4, 1.8], [-29, 8, 2.4, 1.8], [-18, 8, 2.4, 1.8]]],
];
export const roomAt = (x, z) => ROOMS.find(r => x >= r[1] && x <= r[3] && z >= r[2] && z <= r[4]);

/* ---------- tiling scanned surfaces, uv in metres ---------- */
const cache = {};
export function surf(name, size, o = {}) { // o: color, rough, normal, planar, wall, hole, sheen
  const k = name + size + JSON.stringify(o); if (cache[k]) return cache[k];
  const t = TEX[name] || { diff: scanned[name + '_diff'], nor: scanned[name + '_nor'], rough: scanned[name + '_rough'] }, m = new T.MeshStandardMaterial({ map: t.diff, normalMap: t.nor, roughnessMap: t.rough, roughness: o.rough ?? 1, color: o.color ?? 0xffffff, side: o.side ?? T.FrontSide, vertexColors: !!o.vc }); m.normalScale.setScalar(o.normal ?? 1); m.userData.size = size; m.userData.ext = { planar: o.planar, wall: o.wall, hole: o.hole }; return cache[k] = register(m, m.userData.ext);
}
export function uvBox(g, size) { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); if (y >= x && y >= z) u.setXY(i, p.getX(i) / size, p.getZ(i) / size); else if (x >= z) u.setXY(i, p.getZ(i) / size, p.getY(i) / size); else u.setXY(i, p.getX(i) / size, p.getY(i) / size); } return g; }

/* ---------- scanned props from the shared atlas ---------- */
let decorM; const put = {}, geos = {};
const propGeo = name => geos[name] ??= (() => { const n = A.decor.scene.getObjectByName(name); if (!n) { console.warn('no prop ' + name); return null; } A.decor.scene.updateMatrixWorld(true); return bake(n.isMesh ? n : n.children[0], (n.isMesh ? n : n.children[0]).matrixWorld); })();
const decor = () => { const t = TEX.decor; return decorM ??= register(new T.MeshStandardMaterial({ map: t.diff, normalMap: t.nor, roughnessMap: t.rough, metalnessMap: t.rough, roughness: 1, metalness: 1, vertexColors: true }), { wall: 1 }); };
// a prop that can be moved around while playing
export function propMesh(name, tint = 0xffffff) { const g = propGeo(name).clone(), n = g.attributes.position.count, c = new T.Color(tint), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(col, i * 3); g.setAttribute('color', new T.BufferAttribute(col, 3)); const m = new T.Mesh(g, decor()); m.castShadow = m.receiveShadow = true; return m; }
export function place(name, x, y, z, ry = 0, s = 1, o = {}) { if (!propGeo(name)) return;
  const g = geos[name].clone(); g.applyMatrix4(m4.compose(P.set(x, y, z), q.setFromEuler(e.set(o.rx || 0, ry, o.rz || 0, 'YXZ')), S.set(s, s * (o.sy || 1), s))); const c = new T.Color(o.tint ?? 0xffffff), n0 = g.attributes.position.count, col = new Float32Array(n0 * 3); for (let i = 0; i < n0; i++) c.toArray(col, i * 3); g.setAttribute('color', new T.BufferAttribute(col, 3)); const r = o.room || roomAt(x, z)?.[0] || 'out'; (put[r] ??= []).push(g); return g; }
// books are instanced boxes with rounded spines
const books = []; export function shelfBooks(x0, x1, y, z, face = 1, hmax = .3) { let x = x0; while (x < x1 - .03) { const w = .018 + Math.random() * .034, h = hmax * (.68 + Math.random() * .3), d = .15 + Math.random() * .05; if (Math.random() < .07) { x += .05 + Math.random() * .12; continue; } books.push([x + w / 2, y + h / 2, z + face * -.01 * Math.random(), w * .94, h, d, Math.random() < .06 ? .14 : 0]); x += w; } }
// a row of books along z on a case that faces -x
export function sideBooks(z0, z1, y, x, hmax = .28) { const n = books.length; shelfBooks(z0, z1, y, 0, 1, hmax); for (let i = n; i < books.length; i++) { const b = books[i], z = b[0]; b[0] = x + b[2]; b[2] = z; b[7] = -PI / 2; } }
function buildBooks() { const g = new T.BoxGeometry(1, 1, 1, 3, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) > .4 && Math.abs(p.getX(i)) < .3) p.setZ(i, .53); g.computeVertexNormals(); const m = new T.InstancedMesh(g, register(new T.MeshStandardMaterial({ roughness: .62 })), books.length), c = new T.Color(); books.forEach((b, i) => { m.setMatrixAt(i, m4.compose(P.set(b[0], b[1], b[2]), q.setFromEuler(e.set(0, b[7] || 0, b[6])), S.set(b[3], b[4], b[5]))); c.setHSL(Math.random() < .6 ? .02 + Math.random() * .09 : Math.random(), .25 + Math.random() * .4, .12 + Math.random() * .3); if (Math.random() < .14) c.setHSL(.1, .25, .7); m.setColorAt(i, c); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); }

/* ---------- roof with skylights ---------- */
const TOP = 2.975; export const roof = { shadow: null, shell: null };
function pieces(r) { // rectangle minus its skylights -> boxes
  const [, x0, z0, x1, z1, hs] = r, xs = [...new Set([x0, x1, ...hs.flatMap(h => [h[0] - h[2] / 2, h[0] + h[2] / 2])])].sort((a, b) => a - b), out = []; for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1], c = (a + b) / 2, cut = hs.filter(h => Math.abs(c - h[0]) < h[2] / 2).sort((p, k) => p[1] - k[1]); let z = z0; for (const h of cut) { if (h[1] - h[3] / 2 > z) out.push([a, z, b, h[1] - h[3] / 2]); z = h[1] + h[3] / 2; } if (z < z1) out.push([a, z, b, z1]); } return out; }
function buildRoof() {
  const gs = [], slab = (x0, y0, z0, x1, y1, z1) => { const g = new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); uvBox(g, 2.4); gs.push(g); };
  for (const r of ROOMS) for (const [a, b, c, d] of pieces(r)) slab(a, TOP, b, c, TOP + .18, d);
  // front wall above the parapet with tall windows
  const wx = []; for (let x = -45; x <= 45; x += 3.75) if (Math.abs(x) > 1.6) wx.push(x); let px = -46.1; for (const x of [...wx, 47]) { const a = Math.min(x - 1.35, 46.1); if (a > px && !(px < 0 && a > 0)) slab(px, .5, 13.92, a, TOP, 14.08); else if (px < 0 && a > 0) { slab(px, .5, 13.92, -1.38, TOP, 14.08); slab(1.38, .5, 13.92, a, TOP, 14.08); } px = x + 1.35; }
  slab(-46.1, 2.62, 13.92, 46.1, TOP, 14.08);
  const geo = mergeGeometries(gs), ghost = new T.Mesh(geo, new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: T.DoubleSide })); ghost.castShadow = true; ghost.renderOrder = -5; scene.add(ghost); roof.shadow = ghost;
  const fr = [], bar = (x, y, z, w, h, d) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); uvBox(g, 1); fr.push(g); }; for (const x of wx) { bar(x, 1.56, 14, .05, 2.12, .1); for (const s of [-1, 1]) bar(x + s * 1.35, 1.56, 14, .07, 2.12, .2); bar(x, .5, 14, 2.7, .06, .24); bar(x, 1.75, 14, 2.7, .04, .08); }
  for (const r of ROOMS) for (const [x, z, w, d] of r[5]) for (const s of [-1, 1]) { bar(x + s * w / 2, TOP + .12, z, .08, .3, d + .08); bar(x, TOP + .12, z + s * d / 2, w + .08, .3, .08); } bar(0, TOP + .16, 14.12, 92.6, .22, .3); bar(0, TOP + .16, -7.12, 92.6, .22, .3); for (const s of [-1, 1]) bar(s * 46.2, TOP + .16, 3.5, .3, .22, 21.4);
  const shell = new T.Group(); shell.add(new T.Mesh(geo, surf('painted_plaster_wall', 2.4, { color: 0xf3ece2, normal: .5, wall: 1 })), new T.Mesh(mergeGeometries(fr), register(new T.MeshStandardMaterial({ color: 0x24262b, roughness: .45, metalness: .3 }), { wall: 1 })));
  const glassG = []; const pane = (x, y, z, w, h, d) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); glassG.push(g); }; for (const x of wx) pane(x, 1.56, 14, 2.7, 2.12, .02); for (const r of ROOMS) for (const [x, z, w, d] of r[5]) pane(x, TOP + .2, z, w, .02, d); const gl = new T.Mesh(mergeGeometries(glassG), register(new T.MeshStandardMaterial({ color: 0x18222b, roughness: .04, metalness: .6, transparent: true, opacity: .34, depthWrite: false }))); shell.add(gl);
  shell.traverse(o => { o.receiveShadow = true; }); shell.children[1].castShadow = true; scene.add(shell); roof.shell = shell;
}

/* ---------- static batching: one mesh per material and room, colours folded into vertices ---------- */
export function batchStatic(list) {
  const by = new Map(), white = new T.Color(1, 1, 1), tmp = new T.Color(); let before = 0;
  for (const o of list) { const m = o.material; if (!o.parent || o.userData.dyn || Array.isArray(m) || m.transparent || m.emissiveMap || (m.emissive && m.emissive.getHex() && m.emissiveIntensity) || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) continue; if (m.map && !m.userData.size) continue; before++; o.updateMatrixWorld(true);
    P.setFromMatrixPosition(o.matrixWorld); const r = roomAt(P.x, P.z)?.[0] || 'out', x = m.userData.ext || {}, rk = m.map ? m.roughness : Math.round(m.roughness * 6) / 6, mk = m.map ? 0 : Math.round(m.metalness * 4) / 4; const key = [r, m.map?.uuid, m.normalMap?.uuid, m.normalScale.x, rk, mk, m.side, x.planar, x.wall, x.hole, o.castShadow].join('|');
    const g = bake(o, o.matrixWorld), n = g.attributes.position.count, c = new Float32Array(n * 3); tmp.copy(m.color); for (let i = 0; i < n; i++) tmp.toArray(c, i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); if (!by.has(key)) by.set(key, { gs: [], m, r, rk, mk, x, sh: o.castShadow }); by.get(key).gs.push(g); o.parent.remove(o); o.geometry.dispose(); }
  const mats = new Map(), out = []; for (const b of by.values()) { const k = [b.m.map?.uuid, b.m.normalScale.x, b.rk, b.mk, b.m.side, b.x.planar, b.x.wall, b.x.hole].join('|'); let m = mats.get(k); if (!m) { m = new T.MeshStandardMaterial({ map: b.m.map, normalMap: b.m.normalMap, roughnessMap: b.m.roughnessMap, roughness: b.rk, metalness: b.mk, side: b.m.side, vertexColors: true }); m.normalScale.copy(b.m.normalScale); register(m, { ...b.x, wall: 1 }); mats.set(k, m); } const me = new T.Mesh(mergeGeometries(b.gs), m); me.castShadow = b.sh; me.receiveShadow = true; me.userData.room = b.r; scene.add(me); out.push(me); parts.push(me); }
  return { before, after: out.length, meshes: out };
}

/* ---------- baked lighting ---------- */
let gi = null, tex3, lm; const GN = [70, 5, 18], LN = [552, 126];
export async function loadGI() { try { const r = await fetch('assets/gi.bin'); if (!r.ok) return; const b = await r.arrayBuffer(), np = GN[0] * GN[1] * GN[2] * 12, nl = LN[0] * LN[1] * 3; if (b.byteLength !== (np + nl) * 2 * 2) return; const f = new Uint16Array(b); let o = 0; const t = n => { const a = f.subarray(o, o + n); o += n; return a; }; gi = { sun: [t(np), t(nl)], lamp: [t(np), t(nl)] }; } catch { /* the house simply falls back to sky light */ } }
const H2F = (() => { const t = new Float32Array(65536); for (let i = 0; i < 65536; i++) t[i] = T.DataUtils.fromHalfFloat(i); return t; })();
export function relight(ks, kl, cs, amb) { // combine the sky and lamp solutions for the current hour
  if (!gi) { U.uGI.value = 0; return; } const [nx, ny, nz] = GN, N = nx * ny * nz;
  if (!tex3) { tex3 = new T.Data3DTexture(new Float32Array(N * 3 * 4), nx, ny, nz * 3); tex3.type = T.FloatType; tex3.format = T.RGBAFormat; tex3.internalFormat = 'RGBA16F'; tex3.minFilter = tex3.magFilter = T.LinearFilter; U.gi0.value = tex3; lm = new T.DataTexture(new Uint8Array(LN[0] * LN[1] * 4), LN[0], LN[1]); lm.minFilter = lm.magFilter = T.LinearFilter; U.uLM.value = lm; }
  const d = tex3.image.data, [sp, sl] = gi.sun, [lp, ll] = gi.lamp; for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) for (let k = 0; k < 4; k++) d[(c * N + i) * 4 + k] = H2F[sp[i * 12 + c * 4 + k]] * ks * cs[c] + H2F[lp[i * 12 + c * 4 + k]] * kl + (k ? 0 : amb * cs[c]); tex3.needsUpdate = true;
  const L = lm.image.data; for (let i = 0; i < LN[0] * LN[1]; i++) { for (let c = 0; c < 3; c++) L[i * 4 + c] = Math.min(255, Math.sqrt((H2F[sl[i * 3 + c]] * ks * cs[c] + H2F[ll[i * 3 + c]] * kl + amb * .89 * cs[c]) / 8) * 255); L[i * 4 + 3] = 255; } lm.needsUpdate = true; U.uGI.value = 1;
}

/* ---------- per-room reflection probe ---------- */
const crt = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), cc = new T.CubeCamera(.08, 60, crt); cc.coordinateSystem = renderer.coordinateSystem; cc.updateCoordinateSystem(); scene.add(cc); 
// portals: which rooms open onto which. Only rooms you could see into are drawn
const LINKS = { bedroom: ['hall'], hall: ['living'], kitchen: ['hall', 'living', 'cinema'], living: ['fun', 'guest'], fun: ['bath', 'pool'], cinema: ['library', 'pool'], library: ['spa', 'pool'], spa: ['pool'], guest: ['studio', 'games'], studio: ['dressing', 'games'], dressing: ['games'] };
const near = {}; for (const r of ROOMS) near[r[0]] = new Set([r[0]]); for (const a in LINKS) for (const b of LINKS[a]) { near[a].add(b); near[b].add(a); } const near2 = {}; for (const a in near) { near2[a] = new Set(near[a]); for (const b of near[a]) for (const c of near[b]) near2[a].add(c); }
const parts = []; let pvs = '';
export function occlusion(x, z, inside, cam, up = 0) { // x,z = player; returns true when the outdoors can be skipped. up: 1 = on the terrace, 2 = inside the mansion
  if (up) { if (pvs !== 'up') { pvs = 'up'; for (const p of parts) p.visible = false; } if (up < 2) return false; cam.getWorldDirection(P); return P.z < -.35; }
  const r = inside ? roomAt(x, z)?.[0] : null, key = inside ? r : Math.round(x / 6) + '|' + Math.round(z / 6); if (key !== pvs && (r || !inside)) { pvs = key;
    for (const p of parts) { const q = p.userData.room, R = ROOMS.find(o => o[0] === q); if (!R) continue; const d = Math.hypot(Math.max(R[1] - x, 0, x - R[3]), Math.max(R[2] - z, 0, z - R[4])); p.visible = inside ? near[r].has(q) || near2[r].has(q) && d < (p.userData.prop ? 9 : 22) : p.userData.prop ? d < 24 && R[4] > 6 : d < 70; } }
  if (!inside || cam.position.z > 13.6) return false; cam.getWorldDirection(P); return P.z < -.35 && cam.position.y < 2.95; // facing away from the street windows
}
let cur = null, face = 0, todo = 0, stamp = '';
export function updateHouse(x, z, inside, camY, up = null, fy = 0) { // up = the mansion room she is in, fy = height of its floor
  gfx.indoor = inside || !!up; roof.shell.visible = up ? false : !inside || camY < 2.95; U.uFloorY.value = up ? up.y0 > 5 || fy < up.y0 + 3 ? up.y0 : fy : 0; const r = up || (inside ? roomAt(x, z) : null); const st = (r?.[0] || '') + gfx.phase; if (r && st !== stamp) { stamp = st; cur = r; todo = 6; face = 0; }
  if (!r) { U.uRoomOn.value = 0; stamp = ''; }
}
gfx.probe = () => { // refresh one face per frame after entering a room
  if (!todo || !cur) return; const [, x0, z0, x1, z1] = cur, y0 = cur.y0 || 0; cc.position.set((x0 + x1) / 2, y0 + 1.6, (z0 + z1) / 2); if (cur[0] === 'foyer') cc.position.set(0, U.uFloorY.value + 2.1, 1.6); if (cur[0] === 'pool') cc.position.z = 5.4; cc.updateMatrixWorld(true); const was = roof.shell.visible, on = U.uRoomOn.value, cut = U.uCut.value.w; roof.shell.visible = !y0; U.uRoomOn.value = 0; U.uCut.value.w = 0; const pl = U.uPlanarOn.value; U.uPlanarOn.value = 0; const rm = U.uRoom.value; U.uRoom.value = null;
  crt.texture.generateMipmaps = todo === 1; renderer.setRenderTarget(crt, face); renderer.clear(); renderer.render(scene, cc.children[face]); face++; todo--; U.uRoom.value = rm; U.uCut.value.w = cut; U.uPlanarOn.value = pl; roof.shell.visible = was; U.uRoomOn.value = on;
  if (!todo) { U.uRoom.value = crt.texture; U.uRoomC.value.copy(cc.position); U.uRoomA.value.set(x0, y0, z0); U.uRoomB.value.set(x1, cur.y1 || TOP, z1); U.uRoomOn.value = FX.probes ? 1 : 0; }
};

/* ---------- planar floor reflections: the house mirrored at floor level every other frame, blurred by roughness through its mips ---------- */
const frt = new T.WebGLRenderTarget(640, 360, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); let odd = 0; const probe0 = gfx.probe;
gfx.probe = () => {
  probe0(); const on = cur && stamp && FX.reflections && camera.position.y - U.uFloorY.value < 9 && camera.position.y > U.uFloorY.value; if (!on) { U.uPlanarOn.value = 0; return; } if (odd++ % (gfx.lazy ? 4 : 2) && U.uPlanarOn.value) return;
  const was = roof.shell.visible, cut = U.uCut.value.w; roof.shell.visible = !cur.y0; U.uCut.value.w = 0; U.uPlanarOn.value = 0; U.uPlanar.value = null; mirror(U.uFloorY.value, frt, U.uPlanarM.value, 60); U.uPlanar.value = frt.texture; U.uPlanarOn.value = 1; U.uCut.value.w = cut; roof.shell.visible = was;
};

/* ---------- finishing: call once after the rooms are built ---------- */
export function finish(statics) {
  decor(); let tris = 0; for (const r in put) { const m = new T.Mesh(mergeGeometries(put[r]), decorM); m.castShadow = m.receiveShadow = true; m.userData.room = r; m.userData.prop = 1; if (r.startsWith('m:')) roomProps[r] = m; else parts.push(m); tris += m.geometry.index.count / 3; scene.add(m); }
  if (books.length) buildBooks(); buildRoof(); const b = batchStatic(statics); return { props: tris, books: books.length, ...b };
}
