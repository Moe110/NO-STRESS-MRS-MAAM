// Shared scenery tools: scanned surfaces and props, static batching by city chunk, the reflection probe of the room she is in
// and mirror-like floors. Everything that never moves ends up in a handful of draw calls that are skipped when far away.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, camera, renderer, gfx, FX } from './gfx.js';
import { register, scanned, U, POOL, QUAL } from './materials.js';
import { A, TEX, bake } from './assets.js';
import { mirror } from './water.js';

const PI = Math.PI, m4 = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3();
export const roomProps = {}; // scanned decoration of the mansion rooms, shown and hidden from mansion.js
// still things are grouped into 60 m squares of the city
export const CH = 60, chunks = [], chunk = (x, z) => 'c' + Math.floor(x / CH) + ',' + Math.floor(z / CH);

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
  const g = geos[name].clone(); g.applyMatrix4(m4.compose(P.set(x, y, z), q.setFromEuler(e.set(o.rx || 0, ry, o.rz || 0, 'YXZ')), S.set(s, s * (o.sy || 1), s))); const c = new T.Color(o.tint ?? 0xffffff), n0 = g.attributes.position.count, col = new Float32Array(n0 * 3); for (let i = 0; i < n0; i++) c.toArray(col, i * 3); g.setAttribute('color', new T.BufferAttribute(col, 3)); const r = o.room || chunk(x, z); (put[r] ??= []).push(g); return g; }
/* ---------- static batching: one mesh per material and city chunk, colours folded into vertices ---------- */
export function batchStatic(list) {
  const by = new Map(), white = new T.Color(1, 1, 1), tmp = new T.Color(); let before = 0;
  for (const o of list) { const m = o.material; if (!o.parent || o.userData.dyn || Array.isArray(m) || m.transparent || m.emissiveMap || (m.emissive && m.emissive.getHex() && m.emissiveIntensity) || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) continue; if (m.map && !m.userData.size) continue; before++; o.updateMatrixWorld(true);
    P.setFromMatrixPosition(o.matrixWorld); const r = chunk(P.x, P.z), x = m.userData.ext || {}, rk = m.map ? m.roughness : Math.round(m.roughness * 6) / 6, mk = m.map ? 0 : Math.round(m.metalness * 4) / 4; const key = [r, m.map?.uuid, m.normalMap?.uuid, m.normalScale.x, rk, mk, m.side, x.planar, x.wall, x.hole, o.castShadow].join('|');
    const g = bake(o, o.matrixWorld), n = g.attributes.position.count, c = new Float32Array(n * 3); tmp.copy(m.color); for (let i = 0; i < n; i++) tmp.toArray(c, i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); if (!by.has(key)) by.set(key, { gs: [], m, r, rk, mk, x, sh: o.castShadow }); by.get(key).gs.push(g); o.parent.remove(o); o.geometry.dispose(); }
  const mats = new Map(), out = []; for (const b of by.values()) { const k = [b.m.map?.uuid, b.m.normalScale.x, b.rk, b.mk, b.m.side, b.x.planar, b.x.wall, b.x.hole].join('|'); let m = mats.get(k); if (!m) { m = new T.MeshStandardMaterial({ map: b.m.map, normalMap: b.m.normalMap, roughnessMap: b.m.roughnessMap, roughness: b.rk, metalness: b.mk, side: b.m.side, vertexColors: true }); m.normalScale.copy(b.m.normalScale); register(m, { ...b.x, wall: 1 }); mats.set(k, m); } const me = new T.Mesh(mergeGeometries(b.gs), m); me.castShadow = b.sh; me.receiveShadow = true; me.userData.room = b.r; scene.add(me); out.push(me); chunks.push(me); }
  return { before, after: out.length, meshes: out };
}

/* ---------- reflection probe of the room she is in ---------- */
const crt = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), cc = new T.CubeCamera(.08, 60, crt); for (const c of cc.children) c.layers.enable(4); cc.coordinateSystem = renderer.coordinateSystem; cc.updateCoordinateSystem(); scene.add(cc);
let cur = null, face = 0, todo = 0, stamp = '';
export function updateRoom(up, fy = 0) { // up = the mansion room she is in, fy = height of its floor
  gfx.indoor = !!up; U.uFloorY.value = up ? up.y0 > 5 || fy < up.y0 + 3 ? up.y0 : fy : 0; const st = (up?.[0] || '') + gfx.phase; if (up && st !== stamp) { stamp = st; cur = up; todo = 6; face = 0; }
  if (!up) { U.uRoomOn.value = 0; stamp = ''; }
}
const probe = () => { // refresh one face per frame after entering a room
  if (!todo || !cur) return; const [, x0, z0, x1, z1] = cur, y0 = cur.y0; cc.position.set((x0 + x1) / 2, y0 + 1.6, (z0 + z1) / 2); if (cur[0] === 'foyer') cc.position.set(0, U.uFloorY.value + 2.1, 1.6); cc.updateMatrixWorld(true); const on = U.uRoomOn.value, cut = U.uCut.value.w, pl = U.uPlanarOn.value, rm = U.uRoom.value; U.uRoomOn.value = U.uCut.value.w = U.uPlanarOn.value = 0; U.uRoom.value = null;
  crt.texture.generateMipmaps = todo === 1; renderer.setRenderTarget(crt, face); renderer.clear(); renderer.render(scene, cc.children[face]); face++; todo--; U.uRoom.value = rm; U.uCut.value.w = cut; U.uPlanarOn.value = pl; U.uRoomOn.value = on;
  if (!todo) { U.uRoom.value = crt.texture; U.uRoomC.value.copy(cc.position); U.uRoomA.value.set(x0, y0, z0); U.uRoomB.value.set(x1, cur.y1, z1); U.uRoomOn.value = FX.probes ? 1 : 0; }
};

/* ---------- planar reflections: polished floors indoors and the terrace pool, every other frame, blurred by roughness through the mips ---------- */
const frt = new T.WebGLRenderTarget(QUAL.lite ? 320 : 640, QUAL.lite ? 180 : 360, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); let odd = 0;
gfx.probe = () => {
  probe(); const pool = !stamp && gfx.pool?.visible && Math.hypot(camera.position.x - Math.max(POOL.x0, Math.min(POOL.x1, camera.position.x)), camera.position.z - POOL.cz) < 26, y = pool ? POOL.y : U.uFloorY.value, on = (pool || cur && stamp) && FX.reflections && camera.position.y - y < 9 && camera.position.y > y; if (!on) { U.uPlanarOn.value = 0; return; } if (odd++ % (QUAL.lite ? 6 : gfx.lazy ? 4 : 3) && U.uPlanarOn.value) return;
  const cut = U.uCut.value.w; U.uCut.value.w = 0; U.uPlanarOn.value = 0; U.uPlanar.value = null; mirror(y, frt, U.uPlanarM.value, pool ? 160 : 60, pool ? [POOL.x0, POOL.z0, POOL.x1, POOL.z1] : undefined); U.uPlanar.value = frt.texture; U.uPlanarOn.value = 1; U.uCut.value.w = cut;
};

/* ---------- finishing: call once after everything is built ---------- */
export function finish(statics) {
  decor(); let tris = 0; for (const r in put) { const m = new T.Mesh(mergeGeometries(put[r]), decorM); m.castShadow = m.receiveShadow = true; if (r.startsWith('m:')) roomProps[r] = m; else chunks.push(m); tris += m.geometry.index.count / 3; scene.add(m); }
  for (const g of Object.values(geos)) g?.dispose(); const b = batchStatic(statics); for (const m of chunks) { m.geometry.computeBoundingSphere(); m.updateMatrixWorld(); m.matrixAutoUpdate = false; } return { props: tris, ...b };
}
// distance culling of the chunks: x, z = where the camera looks from, far = how much she can see, all = false hides the town
let cx = 1e9, cz = 1e9, was = 0; export function cullChunks(x, z, far, all) { const k = all ? far : 0; if (k === was && Math.hypot(x - cx, z - cz) < 6) return; cx = x; cz = z; was = k; for (const m of chunks) { const s = m.geometry.boundingSphere; m.visible = all && Math.hypot(s.center.x - x, s.center.z - z) - s.radius < far * (m.userData.far || 1); } }
/* ---- things too small to see: every object is measured against its distance. Under a few pixels it moves to a layer no camera looks at,
   and long before that it stops casting a shadow. A few objects are checked per frame, so it costs next to nothing ---- */
const uB = new T.Box3(), uS = new T.Sphere(), uC = new T.Vector3(), uM = []; let ui = 0, ux = 1e9, uz = 1e9;
const take = o => { if (!o.visible) return; if (o.isSkinnedMesh) { uC.setFromMatrixPosition(o.matrixWorld); uB.expandByPoint(uS.center.copy(uC).addScalar(1)); uB.expandByPoint(uS.center.copy(uC).addScalar(-1)); uM.push(o); } else if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position) { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); uS.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); const r = uS.radius; if (r >= 0) { uB.expandByPoint(uC.copy(uS.center).addScalar(r)); uB.expandByPoint(uC.copy(uS.center).addScalar(-r)); } uM.push(o); } for (const c of o.children) take(c); };
function unit(o, p, k) { if (!o.visible || o.isLight || o.isInstancedMesh || o.userData.whole) return; if (o.userData.big) { for (const c of o.children) unit(c, p, k); return; }
  uB.makeEmpty(); uM.length = 0; take(o); if (!uM.length) return; const r = uB.getSize(uC).length() * .5; if (r > 6 && !o.isMesh && o.children.length) { o.userData.big = true; for (const c of o.children) unit(c, p, k); return; }
  const a = r / Math.max(.1, uB.getCenter(uC).distanceTo(p) - r * .6), off = a < k || uOut && r < 1.3 && uIn(uC), cast = a > k * 6; for (const m of uM) { const u = m.userData; if (u.cast === undefined) u.cast = m.castShadow; if (u.cast) m.castShadow = cast && !u.noCast; const lay = off ? 1 : a < .03 ? 4 : 0; if (u.off !== lay) { u.off = lay; m.layers.set(lay); } /* 4: too small for the ripples of a pond or the paint of a car to show it */ } }
let uOut = false; const uIn = c => c.y > 3.2 && c.z < 6 && c.z > -30 && Math.abs(c.x) < 24; // she is in the street: small things inside the mansion cannot be seen from there
export function tiny(scene, cam, low, out) { uOut = out; const p = cam.position, all = scene.children, n = all.length; let c = Math.hypot(p.x - ux, p.z - uz) > 25 ? n : Math.ceil(n / 30); ux = p.x; uz = p.z; while (c--) { const o = all[ui++ % n]; if (o && o.frustumCulled !== false) unit(o, p, low ? .014 : .005); } }
