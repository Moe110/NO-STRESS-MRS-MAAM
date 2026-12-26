// Loads the scanned models and turns them into parts the game can instance, merge or animate.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { register, paintMat } from './materials.js';
import { scene, renderer, addMover, gfx } from './gfx.js';

const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const A = {};
const FILES = ['car', 'car_low', 'island_tree_02', 'fir_sapling', 'shrub_02', 'shrub_03', 'rock_moss_set_01', 'boulder_01', 'street_lamp_01', 'fire_hydrant', 'modular_street_seating', 'utility_box_01', 'covered_car', 'stone_fire_pit', 'planter_box_01', 'facade', 'f_walk_neutral', 'm_walk_neutral', 'f_idle'];
export const PEOPLE = ['Female_Adult_01', 'Female_Adult_05', 'Female_Adult_09', 'Female_Adult_13', 'Business_Female_02', 'Male_Adult_02', 'Male_Adult_06', 'Male_Adult_11', 'Business_Male_02'];
export async function loadAssets(progress) {
  let n = 0; const all = [...FILES, ...PEOPLE];
  await Promise.all(all.map(async f => { A[f] = await L.loadAsync(`assets/models/${f}.glb`); progress(++n / all.length); }));
}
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

/* ---------- cars ---------- */
const glassM = register(new T.MeshPhysicalMaterial({ color: 0x0a1016, metalness: 0, roughness: .03, transparent: true, opacity: .42, depthWrite: false, clearcoat: 1, side: T.DoubleSide }));
const glassFar = register(new T.MeshStandardMaterial({ color: 0x0a1016, metalness: .4, roughness: .06 }));
const emis = {};
function carMat(m, paint, hero) {
  const n = m.name || '';
  if (/^Paint 1/.test(n)) return paint;
  if (n === 'Glass') return hero ? glassM : glassFar;
  if (/Brakelight|Signallight|Headlight/.test(n)) return emis[n] ??= register(new T.MeshStandardMaterial({ color: 0x222222, emissive: n === 'Headlight' ? 0xfff4d8 : n === 'Brakelight' ? 0xff1408 : 0xff8a10, emissiveIntensity: n === 'Headlight' ? 5 : 2.5 }));
  if (/^Paint 2/.test(n)) return m;
  if (m.transmission) m.transmission = 0;
  return register(m);
}
const wheelsOf = r => ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'].map(n => r.getObjectByName(n));
const under = (o, set) => { for (; o; o = o.parent) if (set.includes(o)) return true; return false; };
function buildCar(file, color, hero) {
  const src = A[file].scene, g = new T.Group(), wheels = wheelsOf(src), steer = hero ? src.getObjectByName('InteriorSteeringCylinder') : null; src.updateWorldMatrix(true, true);
  const paint = paintMat(color), mats = [paint], put = (to, list) => list.forEach(p => { const mt = carMat(p.mat, paint, hero), m = new T.Mesh(p.geo, mt); m.castShadow = mt !== glassM; m.receiveShadow = true; to.add(m); if (!mats.includes(mt)) mats.push(mt); });
  A[file].body ??= parts(src, src, o => !under(o, wheels) && !(steer && under(o, [steer]))); put(g, A[file].body);
  A[file].wh ??= wheels.map(w => { const c = new T.Vector3().setFromMatrixPosition(w.matrixWorld), s = new T.Object3D(); s.position.copy(c); s.updateMatrixWorld(); return { c, p: parts(w, s, o => !/BrakePad/.test(o.name)) }; });
  const wh = A[file].wh.map((w, i) => { const piv = new T.Group(), sp = new T.Group(); piv.position.copy(w.c); put(sp, w.p); piv.add(sp); g.add(piv); return { piv, sp, front: i < 2 }; });
  let sw = null; if (steer) { const ref = src.getObjectByName('InteriorSteeringWheel01'), f = new T.Group(); f.position.setFromMatrixPosition(ref.matrixWorld); f.quaternion.setFromRotationMatrix(new T.Matrix4().extractRotation(ref.matrixWorld)); const s = new T.Object3D(); s.position.copy(f.position); s.quaternion.copy(f.quaternion); s.updateMatrixWorld(); sw = new T.Group(); put(sw, parts(steer, s)); f.add(sw); g.add(f); }
  scene.add(g); addMover(g); return { g, wh, sw, paint, mats };
}
export function heroCar(color) {
  const c = buildCar('car', color, true); c.mats = c.mats.map(m => m); let cur;
  c.setEnv = t => { if (t === cur) return; cur = t; c.mats.forEach(m => { if (m.isMeshStandardMaterial) { m.envMap = t; m.envMapIntensity = 1; m.needsUpdate = true; } }); };
  gfx.hero = c; return c;
}
export const trafficCar = color => buildCar('car_low', color, false);

/* ---------- people ---------- */
const clips = {};
function clip(n) { if (clips[n]) return clips[n]; const c = A[n].animations[0].clone(); c.tracks = c.tracks.filter(t => !/^RootNode|Footsteps|MotionExtraction/.test(t.name)); return clips[n] = c; }
export function person(name) {
  const g = new T.Group(), r = skClone(A[name].scene); g.add(r); const f = /Female/.test(name);
  r.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (/glasses/.test(o.material.name)) { o.material.color.set(0x111111); o.material.map = null; } register(o.material); });
  const mx = new T.AnimationMixer(r), walk = mx.clipAction(clip(f ? 'f_walk_neutral' : 'm_walk_neutral')), idle = mx.clipAction(clip('f_idle')); walk.play(); idle.play(); idle.weight = 0;
  scene.add(g); const mv = addMover(g); let w = 1;
  return { g, mv, update(dt, moving = 1, rate = 1) { w += (moving - w) * Math.min(1, dt * 10); walk.weight = w; idle.weight = 1 - w; walk.timeScale = rate; mx.update(dt); }, offset(t) { walk.time = t; } };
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
export function defineKinds() {
  const lod = f => ['L0', 'L1'].map(n => parts(node(f, n), A[f].scene));
  const K = (n, levels, dist, cap, shadow = levels.map(() => true)) => { kinds[n] = { items: [], dist, sets: levels.map((ps, l) => ps.map(p => { const m = new T.InstancedMesh(p.geo, p.mat, cap[l]); m.count = 0; m.frustumCulled = false; m.castShadow = shadow[l]; m.receiveShadow = true; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.setColorAt(0, new T.Color(1, 1, 1)); scene.add(m); return m; })), cap }; };
  for (const [n, f] of [['oak', 'island_tree_02'], ['fir', 'fir_sapling']]) { const l = lod(f); K(n, [...l, impostor(l[0])], [17, 62, 420], [40, 260, 2600]); }
  { const l = lod('shrub_02'); K('shrub', l, [13, 95], [60, 900], [true, true]); } { const l = lod('shrub_03'); K('flower', l, [10, 48], [160, 900], [false, false]); }
  const rs = A.rock_moss_set_01.scene; for (let i = 1; i <= 6; i++) { const o = rs.getObjectByName('rock_moss_set_01_rock0' + i); const ps = parts(o, rs), b = new T.Box3(); ps.forEach(p => { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox); }); ps.forEach(p => p.geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y - (b.max.y - b.min.y) * .35, -(b.min.z + b.max.z) / 2)); K('rock' + i, [ps], [130], [90]); } K('boulder', [prop('boulder_01')], [150], [60]);
}
const q = new T.Quaternion(), e = new T.Euler(), P = new T.Vector3(), S = new T.Vector3();
export function scatter(kind, x, y, z, s, ry = Math.random() * 6.283, tint = 1, sy = 1) { P.set(x, y, z); S.set(s, s * sy, s); q.setFromEuler(e.set(0, ry, 0)); kinds[kind].items.push({ x, z, m: new T.Matrix4().compose(P, q, S), c: new T.Color(tint, tint, tint) }); dirty = true; }
export function updateLOD(x, z) {
  if (!dirty && Math.hypot(x - lastX, z - lastZ) < 2.5) return; lastX = x; lastZ = z; dirty = false;
  for (const n in kinds) { const k = kinds[n], cnt = k.sets.map(() => 0); for (const i of k.items) { const d = Math.hypot(i.x - x, i.z - z); let l = k.dist.findIndex(v => d < v); if (l < 0) continue; while (l < cnt.length && cnt[l] >= k.cap[l]) l++; if (l >= cnt.length) continue; for (const m of k.sets[l]) { m.setMatrixAt(cnt[l], i.m); m.setColorAt(cnt[l], i.c); } cnt[l]++; }
    k.sets.forEach((ms, l) => ms.forEach(m => { m.count = cnt[l]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.visible = cnt[l] > 0; })); }
}
// plain instancing for man-made props, one InstancedMesh per material
export function instance(ps, mats, o = {}) { if (!mats.length) return; for (const p of ps) { const m = new T.InstancedMesh(p.geo, p.mat, mats.length); mats.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = o.shadow !== false; m.receiveShadow = true; m.computeBoundingSphere(); (o.parent || scene).add(m); } }
