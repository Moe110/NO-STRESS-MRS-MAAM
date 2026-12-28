// Loads the scanned models and turns them into parts the game can instance, merge or animate.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { register, scanned, QUAL } from './materials.js';
import { scene, renderer, addMover } from './gfx.js';
import { lod, twin } from './lod.js';

const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const A = {}, TEX = {};
const SURF = ['velour_velvet', 'rough_linen', 'poly_wool_herringbone', 'painted_plaster_wall', 'curly_teddy_natural', 'long_white_tiles', 'marble_01', 'large_floor_tiles_02', 'laminate_floor_02', 'herringbone_parquet', 'decor'];
const TOWN = ['aerial_grass_rock', 'asphalt_02', 'brick_wall_10', 'clay_roof_tiles_02', 'cobblestone_floor_04', 'concrete_pavers_03', 'grey_roof_tiles_02', 'leafy_grass', 'pavement_02', 'red_brick_03', 'rock_wall_17', 'white_stucco', 'wood_planks_grey', 'yellow_plaster'];
const FILES = ['island_tree_02', 'fir_sapling', 'shrub_02', 'shrub_03', 'rock_moss_set_01', 'boulder_01', 'street_lamp_01', 'fire_hydrant', 'modular_street_seating', 'utility_box_01', 'covered_car', 'stone_fire_pit', 'planter_box_01', 'facade', 'f_walk_neutral', 'm_walk_neutral', 'f_idle', 'f_run_neutral', 'f_sit_chair_idle_neutral_01', 'hero', 'decor', 'porsche_911', 'garage'];
export const PEOPLE = ['Female_Adult_01', 'Male_Adult_02', 'Business_Female_02', 'Male_Adult_06', 'Female_Adult_05', 'Male_Adult_11', 'Female_Adult_09', 'Female_Adult_13', 'Business_Male_02'];
export async function loadAssets(progress) {
  let n = 0; const all = [...FILES, ...PEOPLE.slice(0, 1)], total = all.length + (SURF.length + TOWN.length) * 3; const K = new KTX2Loader().setTranscoderPath('./vendor/three/addons/libs/basis/').detectSupport(renderer);
  const town = Promise.all(TOWN.flatMap(name => ['diff', 'nor', 'rough'].map(async k => { const t = await K.loadAsync(`assets/ktx/${name}_${k}.ktx2`); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = k === 'diff' ? T.SRGBColorSpace : T.NoColorSpace; scanned[name + '_' + k] = t; progress(++n / total); })));
  const tx = Promise.all(SURF.flatMap(name => ['diff', 'nor', 'rough'].map(async k => { const t = await K.loadAsync(`assets/ktx/${name}_${name === 'decor' && k === 'rough' ? 'arm' : k}.ktx2`); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = k === 'diff' ? T.SRGBColorSpace : T.NoColorSpace; (TEX[name] ??= {})[k] = t; progress(++n / total); })));
  await Promise.all(all.map(async f => { A[f] = await L.loadAsync(`assets/models/${f}.glb`); progress(++n / total); }));
  await tx; await town; K.dispose();
}
// the other townspeople arrive one by one while you already play
export async function morePeople(max, each) { for (const f of PEOPLE.slice(1, max)) { try { A[f] ??= await L.loadAsync(`assets/models/${f}.glb`); each(f); } catch { /* one neighbour fewer */ } await new Promise(r => setTimeout(r, 250)); } }
// models that are only fetched when somebody needs them; net.js already tries again, so a failure here means the file is not there
export async function fetchModel(f) { try { return A[f] ??= await L.loadAsync(`assets/models/${f}.glb`); } catch { return null; } }
// float geometry in the space of `m`
export function bake(mesh, m) {
  const g = mesh.geometry, o = new T.BufferGeometry(), n = g.attributes.position.count;
  const cp = (a, k) => { const r = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) r[i * k + j] = a.getComponent(i, j); return new T.BufferAttribute(r, k); };
  o.setAttribute('position', cp(g.attributes.position, 3)); o.setAttribute('normal', cp(g.attributes.normal, 3)); o.setAttribute('uv', g.attributes.uv ? cp(g.attributes.uv, 2) : new T.BufferAttribute(new Float32Array(n * 2), 2));
  o.setIndex(g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i)); o.applyMatrix4(m); return o;
}
const rel = (o, root) => new T.Matrix4().copy(root.matrixWorld).invert().multiply(o.matrixWorld);
// [{geo, mat}] merged per material for every mesh under root accepted by `f`
export function parts(root, space = root, f = () => true) {
  root.updateWorldMatrix(true, true); space.updateWorldMatrix(true, false); const by = new Map();
  root.traverse(o => { if (!o.isMesh || !f(o)) return; const g = bake(o, rel(o, space)); by.has(o.material) ? by.get(o.material).push(g) : by.set(o.material, [g]); });
  return [...by].map(([mat, gs]) => ({ mat:  register(mat, { leaf: /leaves|twigs|shrub/.test(mat.name) }), geo: gs.length > 1 ? mergeGeometries(gs) : gs[0] }));
}
export const node = (f, n) => A[f].scene.getObjectByName(n);
export function prop(f, names) { // merged static prop, origin at its base
  const r = A[f].scene; return parts(r, r, o => !names || names.some(n => { for (let p = o; p; p = p.parent) if (p.name === n) return true; return false; }));
}

/* ---------- people ---------- */
const NPCU = { uWetMe: { value: 0 } }, clips = {};
function clip(n) { if (clips[n]) return clips[n]; const c = A[n].animations[0].clone(); c.tracks = c.tracks.filter(t => !/^RootNode|Footsteps|MotionExtraction/.test(t.name)); return clips[n] = c; }
// dress(g, bones): last changes to the model while it still stands in its rest pose, see looks.js
export function person(name, dress) {
  const g = new T.Group(), r = skClone(A[name].scene); g.add(r); const f = /Female/.test(name);
  r.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (o.geometry.attributes.color) { o.geometry.deleteAttribute('color'); o.material.vertexColors = false; } /* plain white in some files, missing in others: without it everyone shares the shaders made behind the loading screen */ if (/glasses/.test(o.material.name)) { o.material.color.set(0x111111); o.material.map = null; } register(o.material, /head|body/.test(o.material.name) ? { human: { kind: 'npc', u: NPCU } } : {}); });
  const mx = new T.AnimationMixer(r), sit = mx.clipAction(clip('f_sit_chair_idle_neutral_01')), walk = mx.clipAction(clip(f ? 'f_walk_neutral' : 'm_walk_neutral')), idle = mx.clipAction(clip('f_idle')); walk.play(); idle.play(); sit.play(); idle.weight = sit.weight = 0; const B = {}; r.traverse(o => { if (o.isBone || /^Bip01/.test(o.name)) B[o.name.replace(/^Bip01_?/, '') || 'root'] = o; }); dress?.(g, B);
  scene.add(g); const mv = addMover(g); let w = 1, ws = 0;
  return { g, mv, B, seated: 0, update(dt, moving = 1, rate = 1) { w += (moving - w) * Math.min(1, dt * 10); ws += (this.seated - ws) * Math.min(1, dt * 7); walk.weight = w * (1 - ws); idle.weight = (1 - w) * (1 - ws); sit.weight = ws; walk.timeScale = rate; mx.update(dt); }, offset(t) { walk.time = t; } };
}

/* ---------- level-of-detail scatter for vegetation and rocks ---------- */
const kinds = {}; let lastX = 1e9, lastZ = 1e9, dirty = false;
function impostor(ps) { // photograph the detailed tree once and use it on two crossed cards far away
  const s = new T.Scene(), box = new T.Box3(); ps.forEach(p => { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); s.add(new T.Mesh(p.geo, new T.MeshBasicMaterial({ map: p.mat.map, alphaTest: p.mat.alphaTest, side: T.DoubleSide, color: p.mat.color }))); });
  const c = box.getCenter(new T.Vector3()), z = box.getSize(new T.Vector3()), hw = Math.max(z.x, z.z) / 2 * 1.02, hh = z.y / 2 * 1.01, cam = new T.OrthographicCamera(-hw, hw, hh, -hh, .1, 50);
  const rt = new T.WebGLRenderTarget(512, 512, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, samples: 4 }); cam.position.set(c.x, c.y, c.z + 20); cam.updateMatrixWorld(); const cc = renderer.getClearColor(new T.Color()).clone(), ca = renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0x2c3a12, 0); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(null); renderer.setClearColor(cc, ca);
  const mk = a => { const g = new T.PlaneGeometry(hw * 2, hh * 2); const n = g.attributes.normal; for (let i = 0; i < 4; i++) { const v = new T.Vector3(g.attributes.position.getX(i) / hw * .7, .75, .45).normalize(); n.setXYZ(i, v.x, v.y, v.z); } g.rotateY(a); g.translate(c.x, c.y, c.z); return g; };
  return [{ geo: mergeGeometries([mk(0), mk(Math.PI / 2)]), mat: register(new T.MeshStandardMaterial({ map: rt.texture, alphaTest: .42, side: T.DoubleSide, roughness: 1, color: 0xffffff }), { leaf: true }) }];
}
// the same foliage with fewer, larger leaves: from a few metres away nobody can count them
function thin(ps, keep) {
  return ps.map(p => { if (!p.mat._cards) return p; const g = p.geo, ix = g.index.array, n = g.attributes.position.count, up = Int32Array.from({ length: n }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < ix.length; i += 3) { const a = root(ix[i]); up[root(ix[i + 1])] = a; up[root(ix[i + 2])] = root(a); }
    const c = new Map(), pos = g.attributes.position.array; for (let i = 0; i < n; i++) { const r = root(i); let q = c.get(r); if (!q) c.set(r, q = [0, 0, 0, 0, (Math.sin(c.size * 78.233 + 1.7) * 43758.5453 % 1 + 1) % 1]); q[0] += pos[i * 3]; q[1] += pos[i * 3 + 1]; q[2] += pos[i * 3 + 2]; q[3]++; }
    const to = new Int32Array(n).fill(-1), from = []; for (let i = 0; i < n; i++) if (c.get(root(i))[4] < keep) { to[i] = from.length; from.push(i); } const o = new T.BufferGeometry(), k = keep ** -.36, id = []; for (const [name, a] of Object.entries(g.attributes)) { const z = a.itemSize, d = new Float32Array(from.length * z); from.forEach((i, j) => { for (let e = 0; e < z; e++) d[j * z + e] = a.array[i * z + e]; }); o.setAttribute(name, new T.BufferAttribute(d, z)); }
    const d = o.attributes.position.array; from.forEach((i, j) => { const q = c.get(root(i)); for (let e = 0; e < 3; e++) { const m = q[e] / q[3]; d[j * 3 + e] = m + (d[j * 3 + e] - m) * k; } }); const tr = []; for (let i = 0; i < ix.length; i += 3) if (to[ix[i]] >= 0) tr.push([c.get(root(ix[i]))[4], i]); tr.sort((a, b) => a[0] - b[0]); for (const [, i] of tr) id.push(to[ix[i]], to[ix[i + 1]], to[ix[i + 2]]); o.setIndex(id); o.userData.mix = id.length; /* mixed order: any first part of the list is an even, lighter crown */ return { mat: p.mat, geo: o }; });
}
export function defineKinds() {
  if (kinds.oak) return;
  const lod = f => ['L0', 'L1'].map(n => parts(node(f, n), A[f].scene));
  const K = (n, levels, dist, cap, shadow = levels.map(() => true)) => { kinds[n] = { items: [], dist, sets: levels.map((ps, l) => ps.map(p => { const m = new T.InstancedMesh(p.geo, p.mat, cap[l]); m.count = 0; m.frustumCulled = false; m.castShadow = shadow[l]; m.receiveShadow = true; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.setColorAt(0, new T.Color(1, 1, 1)); scene.add(m); return m; })), cap }; return kinds[n]; };
  for (const [n, f] of [['oak', 'island_tree_02'], ['fir', 'fir_sapling']]) { const l = lod(f), far = thin(l[1], .42), oak = n === 'oak', k = K(n, [thin(l[0], .36), thin(l[1], .72), far, impostor(l[0])], oak ? [QUAL.low ? 0 : 8, QUAL.low ? 12 : 16, 40, 420] : [QUAL.low ? 0 : 7, QUAL.low ? 12 : 16, 42, 420], [2, 60, 260, 2600], [false, false, false, true]);
    // all the near ones cast their shadow with the light version: a shadow pixel is far bigger than a leaf
    k.sh = K(n + ' shade', [thin(l[1], .28)], [48], [320]).sets[0]; delete kinds[n + ' shade']; k.sh.forEach(m => { m._only = 'shadow'; }); k.shFar = oak ? 42 : 48; }
  { const l = lod('shrub_02'), k = K('shrub', [...l, thin(l[1], .4)], [5, 26, 95], [40, 300, 900], [false, false, false]); k.sh = K('shrub shade', [thin(l[1], .3)], [40], [320]).sets[0]; delete kinds['shrub shade']; k.sh.forEach(m => { m._only = 'shadow'; }); k.shFar = 45; } { const l = lod('shrub_03'); K('flower', l, [10, 48], [160, 900], [false, false]); }
  const rs = A.rock_moss_set_01.scene; for (let i = 1; i <= 6; i++) { const o = rs.getObjectByName('rock_moss_set_01_rock0' + i); const ps = parts(o, rs), b = new T.Box3(); ps.forEach(p => { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox); }); ps.forEach(p => p.geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y - (b.max.y - b.min.y) * .35, -(b.min.z + b.max.z) / 2)); K('rock' + i, [ps, ps], [12, 130], [20, 90], [true, true]); } K('boulder', [prop('boulder_01')], [150], [60]);
}
const q = new T.Quaternion(), e = new T.Euler(), P = new T.Vector3(), S = new T.Vector3();
export function scatter(kind, x, y, z, s, ry = Math.random() * 6.283, tint = 1, sy = 1) { P.set(x, y, z); S.set(s, s * sy, s); q.setFromEuler(e.set(0, ry, 0)); kinds[kind].items.push({ x, z, m: new T.Matrix4().compose(P, q, S), c: new T.Color(tint, tint, tint) }); dirty = true; }
/* ---------- culling: every instanced prop, plant and building part is tested against the view, distance and its level of detail ---------- */
const groups = [], fr = new T.Frustum(), pm = new T.Matrix4(), sp = new T.Sphere(), dir = new T.Vector3(), d0 = new T.Vector3(); let lastT = -9;
// plain instancing for man-made props, one InstancedMesh per material
export function instance(ps, mats, o = {}) {
  if (!mats.length) return; const box = new T.Box3(); ps.forEach(p => { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }); const c = box.getCenter(new T.Vector3()), r0 = box.getSize(new T.Vector3()).length() / 2;
  const n = mats.length, pos = new Float32Array(n * 4), src = new Float32Array(n * 16), v = new T.Vector3(); mats.forEach((m, i) => { m.toArray(src, i * 16); v.copy(c).applyMatrix4(m); const r = r0 * m.getMaxScaleOnAxis(); pos.set([v.x, v.y, v.z, r], i * 4); });
  // detailed props get a second and third set for the ones further off, so one lamp close by does not make the whole street detailed
  const fine = n > 1 && ps.some(p => (p.geo.index || p.geo.attributes.position).count > 900), sets = Array.from({ length: fine ? 4 : 1 }, (_, i) => ps.map(p => { const m = new T.InstancedMesh(i ? twin(p.geo) : p.geo, p.mat, n); m.frustumCulled = false; m.castShadow = o.shadow !== false; m.receiveShadow = true; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceMatrix.array.set(src); (o.parent || scene).add(m); return m; }));
  groups.push({ sets, face: o.face,  cnt: sets.map(() => 0), n, pos, src, far: o.far || Math.max(70, r0 * 95), key: -1 });
}
// call every frame; does real work only after the camera moved or turned. `k` scales draw distances (indoors, weak devices)
export function cull(cam, x, z, k = 1, now = 0) {
  cam.getWorldDirection(dir); if (!dirty && now - lastT < 1 && Math.hypot(x - lastX, z - lastZ) < 1.6 && dir.dot(d0) > .9985 && now - lastT < .8) return; lastX = x; lastZ = z; lastT = now; dirty = false; d0.copy(dir);
  pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); const near = k / Math.sqrt(lod.need); // in a view with too much in it the light versions start closer
  for (const g of groups) { let key = 0; const P = g.pos, far = g.far * k, C = g.cnt.fill(0), many = C.length > 1; for (let i = 0; i < g.n; i++) { const j = i * 4, dx = P[j] - x, dz = P[j + 2] - z, r = P[j + 3], d = Math.sqrt(dx * dx + dz * dz) - r; if (d > far) continue; if (g.face && g.src[i * 16 + 8] * dx + g.src[i * 16 + 10] * dz > 2.5) continue; /* windows on the far side of a house */ sp.center.set(P[j], P[j + 1], P[j + 2]); sp.radius = r + (d < 45 ? 13 : 4); if (!fr.intersectsSphere(sp)) continue; const l = many ? d < 11 * near ? 0 : d < 34 * near ? 1 : d < 85 ? 2 : 3 : 0; key = (key * 31 + i * 4 + l + 1) | 0; const A = g.sets[l][0].instanceMatrix.array, a = C[l]++ * 16, b = i * 16; for (let q = 0; q < 16; q++) A[a + q] = g.src[b + q]; }
    if (key === g.key) continue; g.key = key; g.sets.forEach((ms, l) => { const c = C[l], A = ms[0].instanceMatrix.array; for (const m of ms) { if (m !== ms[0]) m.instanceMatrix.array.set(A.subarray(0, c * 16)); m.count = c; m.visible = c > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, c * 16); m.instanceMatrix.needsUpdate = true; } }); }
  for (const n in kinds) { const K = kinds[n], cnt = K.cnt ??= K.sets.map(() => 0); let sn = 0; cnt.fill(0); for (const i of K.items) { const d = Math.hypot(i.x - x, i.z - z); let l = -1; for (let q = 0; q < K.dist.length; q++) if (d < K.dist[q] * (q && q < K.dist.length - 1 ? near : k)) { l = q; break; } if (l < 0) continue; const h = i.h ??= i.m.elements[5] * 1.6 + 1; sp.center.set(i.x, h * .5, i.z); sp.radius = h + (d < 45 ? 12 : 4); if (!fr.intersectsSphere(sp)) continue; if (K.sh && d < K.shFar * near && sn < 320) { for (const m of K.sh) { m.setMatrixAt(sn, i.m); } sn++; } while (l < cnt.length && cnt[l] >= K.cap[l]) l++; if (l >= cnt.length) continue; const s = K.sets[l], c = cnt[l]++; for (let q = 0; q < s.length; q++) { s[q].setMatrixAt(c, i.m); s[q].setColorAt(c, i.c); } }
    if (K.sh) for (const m of K.sh) { m.count = sn; m.visible = sn > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, sn * 16); m.instanceMatrix.needsUpdate = true; }
    K.sets.forEach((ms, l) => { const c = cnt[l]; for (const m of ms) { m.count = c; m.visible = c > 0; if (!c) continue; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, c * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, c * 3); m.instanceColor.needsUpdate = true; } }); }
}
