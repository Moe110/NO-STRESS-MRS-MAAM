// Loads the scanned models and turns them into parts the game can instance, merge or animate.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { register, paintMat, scanned } from './materials.js';
import { wheelGeo } from './cars.js';
import { scene, renderer, addMover, gfx } from './gfx.js';

const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const A = {}, TEX = {};
const SURF = ['velour_velvet', 'rough_linen', 'poly_wool_herringbone', 'painted_plaster_wall', 'curly_teddy_natural', 'long_white_tiles', 'marble_01', 'large_floor_tiles_02', 'laminate_floor_02', 'herringbone_parquet', 'decor'];
const TOWN = ['aerial_grass_rock', 'asphalt_02', 'brick_wall_10', 'clay_roof_tiles_02', 'cobblestone_floor_04', 'concrete_pavers_03', 'grey_roof_tiles_02', 'leafy_grass', 'pavement_02', 'red_brick_03', 'rock_wall_17', 'white_stucco', 'wood_planks_grey', 'yellow_plaster'];
const FILES = ['car', 'island_tree_02', 'fir_sapling', 'shrub_02', 'shrub_03', 'rock_moss_set_01', 'boulder_01', 'street_lamp_01', 'fire_hydrant', 'modular_street_seating', 'utility_box_01', 'covered_car', 'stone_fire_pit', 'planter_box_01', 'facade', 'f_walk_neutral', 'm_walk_neutral', 'f_idle', 'f_run_neutral', 'f_sit_chair_idle_neutral_01', 'hero', 'decor'];
export const PEOPLE = ['Female_Adult_01', 'Female_Adult_05', 'Female_Adult_09', 'Female_Adult_13', 'Business_Female_02', 'Male_Adult_02', 'Male_Adult_06', 'Male_Adult_11', 'Business_Male_02'];
export async function loadAssets(progress) {
  let n = 0; const all = [...FILES, ...PEOPLE.slice(0, 1)], total = all.length + (SURF.length + TOWN.length) * 3; const K = new KTX2Loader().setTranscoderPath('./vendor/three/addons/libs/basis/').detectSupport(renderer);
  const town = Promise.all(TOWN.flatMap(name => ['diff', 'nor', 'rough'].map(async k => { const t = await K.loadAsync(`assets/ktx/${name}_${k}.ktx2`); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = k === 'diff' ? T.SRGBColorSpace : T.NoColorSpace; scanned[name + '_' + k] = t; progress(++n / total); })));
  const tx = Promise.all(SURF.flatMap(name => ['diff', 'nor', 'rough'].map(async k => { const t = await K.loadAsync(`assets/ktx/${name}_${name === 'decor' && k === 'rough' ? 'arm' : k}.ktx2`); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = k === 'diff' ? T.SRGBColorSpace : T.NoColorSpace; (TEX[name] ??= {})[k] = t; progress(++n / total); })));
  await Promise.all(all.map(async f => { A[f] = await L.loadAsync(`assets/models/${f}.glb`); progress(++n / total); }));
  await tx; await town; K.dispose();
}
// the other townspeople arrive one by one while you already play
export async function morePeople(max, each) { for (const f of PEOPLE.slice(1, max)) { try { A[f] ??= await L.loadAsync(`assets/models/${f}.glb`); each(f); } catch { /* one neighbour fewer */ } await new Promise(r => setTimeout(r, 250)); } }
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

/* ---------- the player's car: panels, roof, windows and rims are separate so they can move or be swapped ---------- */
const glassM = register(new T.MeshPhysicalMaterial({ color: 0x0a1016, metalness: 0, roughness: .03, transparent: true, opacity: .42, depthWrite: false, clearcoat: 1, side: T.DoubleSide }), { drops: 1 });
const mirrorM = (c, k, x = {}) => register(new T.MeshStandardMaterial({ color: 0x222222, emissive: c, emissiveIntensity: k, ...x }));
const LAMP = { Headlight: mirrorM(0xfff4d8, 1), Brakelight: mirrorM(0xff1408, .6), Signallight: mirrorM(0xff8a10, 0) }, sigL = mirrorM(0xff8a10, 0), sigR = mirrorM(0xff8a10, 0);
const rimA = register(new T.MeshStandardMaterial({ color: 0xc9ccd0, metalness: .9, roughness: .24 })), rimB = register(new T.MeshStandardMaterial({ color: 0x1b1c1f, metalness: .7, roughness: .35 }));
function carMat(m, paint) {
  const n = m.name || ''; if (/^Paint 1/.test(n)) return paint; if (n === 'Glass') return glassM; if (LAMP[n]) return LAMP[n]; if (n === 'Rim1') return rimA; if (n === 'Rim2') return rimB;
  if (/^Paint 2/.test(n)) return m; if (m.transmission) m.transmission = 0; return register(m);
}
const wheelsOf = r => ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'].map(n => r.getObjectByName(n));
const under = (o, set) => { for (; o; o = o.parent) if (set.includes(o)) return true; return false; };
export function heroCar(color) {
  const src = A.car.scene, g = new T.Group(), body = new T.Group(), roof = new T.Group(), win = new T.Group(), wheels = wheelsOf(src), steer = src.getObjectByName('InteriorSteeringCylinder'); src.updateWorldMatrix(true, true); g.add(body); body.add(roof, win);
  const ROOF = ['BodyRoofPanel'].map(n => src.getObjectByName(n)), WIN = ['BodyDoorRWindow', 'BodyDoorLWindow'].map(n => src.getObjectByName(n));
  const paint = paintMat(color), mats = [paint], put = (to, list) => list.map(p => { const mt = carMat(p.mat, paint), m = new T.Mesh(p.geo, mt); m.castShadow = mt !== glassM; m.receiveShadow = true; to.add(m); if (!mats.includes(mt)) mats.push(mt); return m; });
  put(body, parts(src, src, o => !under(o, wheels) && !under(o, steer ? [steer] : []) && !under(o, ROOF) && !under(o, WIN))); ROOF.forEach(o => put(roof, parts(o, src))); WIN.forEach(o => put(win, parts(o, src)));
  const wh = wheels.map((w, i) => { const c = new T.Vector3().setFromMatrixPosition(w.matrixWorld), s = new T.Object3D(); s.position.copy(c); s.updateMatrixWorld(); const piv = new T.Group(), sp = new T.Group(); piv.position.copy(c); const ms = put(sp, parts(w, s, o => !/BrakePad/.test(o.name))); piv.add(sp); g.add(piv); return { piv, sp, front: i < 2, y0: c.y, side: i & 1 ? -1 : 1, rims: ms.filter(m => m.material === rimA || m.material === rimB), alt: null }; });
  let sw = null; { const ref = src.getObjectByName('InteriorSteeringWheel01'), f = new T.Group(); f.position.setFromMatrixPosition(ref.matrixWorld); f.quaternion.setFromRotationMatrix(new T.Matrix4().extractRotation(ref.matrixWorld)); const s = new T.Object3D(); s.position.copy(f.position); s.quaternion.copy(f.quaternion); s.updateMatrixWorld(); sw = new T.Group(); put(sw, parts(steer, s)); f.add(sw); body.add(f); }
  // indicator repeaters on all four corners, one material per side
  for (const s of [1, -1]) for (const [x, y, z, w] of [[.86, .585, 2.17, .15], [.9, .885, -1.5, .13]]) { const m = new T.Mesh(new T.CapsuleGeometry(.012, w, 4, 8).rotateZ(Math.PI / 2), s > 0 ? sigL : sigR); m.position.set(s * x, y, z); m.rotation.y = s * (z > 0 ? .55 : -.3); body.add(m); }
  // the cabin: charcoal instead of pitch black, with a little bounce light of its own
  const cabin = mats.filter(m => /^(Interior|Floormat|Panel|Dashboard)/.test(m.name)); cabin.forEach(m => { m.color.set(/Carmine/.test(m.name) ? 0x9c2f26 : /Dash/.test(m.name) ? 0x34353a : /Floor/.test(m.name) ? 0x232427 : 0x4a4744); m.emissive.copy(m.color); m.emissiveIntensity = .1; });
  const altM = register(new T.MeshStandardMaterial({ vertexColors: true, metalness: .85, roughness: .28 })), altG = {}; mats.push(altM);
  scene.add(g); addMover(g); let cur, open = 0, goal = 0;
  const c = { g, body, wh, sw, paint, mats, get open() { return open; },
    setEnv(t) { if (t === cur) return; cur = t; mats.forEach(m => { if (m.isMeshStandardMaterial) { m.envMap = t; m.envMapIntensity = 1; m.needsUpdate = true; } }); },
    setPaint(col, fin = 0) { paint.color.set(col); paint.metalness = [.55, .75, .05, .1][fin]; paint.roughness = [.34, .22, .3, .62][fin]; paint.clearcoat = fin === 3 ? 0 : 1; }, // metallic, pearl, solid, matte
    setRims(style, col) { rimA.color.set(col); altM.color.set(col); for (const w of wh) { w.rims.forEach(m => { m.visible = !style; }); if (w.alt) w.alt.visible = false; if (style) { altG[style] ??= wheelGeo(style, false, .425); w.alt ??= (() => { const m = new T.Mesh(altG[style], altM); m.rotation.y = w.side > 0 ? 0 : Math.PI; m.castShadow = true; w.sp.add(m); return m; })(); w.alt.geometry = altG[style]; w.alt.visible = true; } } },
    glow(v) { cabin.forEach(m => { m.emissiveIntensity = v; }); }, setTint(v) { glassM.opacity = v; }, setRoof(o) { goal = o ? 1 : 0; },
    lights(head, brake, left, right) { LAMP.Headlight.emissiveIntensity = head ? 7 : .7; LAMP.Brakelight.emissiveIntensity = brake ? 6 : head ? 1.3 : .25; sigL.emissiveIntensity = left ? 7 : 0; sigR.emissiveIntensity = right ? 7 : 0; LAMP.Signallight.emissiveIntensity = left && right ? 5 : 0; },
    update(dt) { if (Math.abs(goal - open) < 1e-3) open = goal; else open += Math.sign(goal - open) * Math.min(dt / 2.2, Math.abs(goal - open)); const w = Math.min(1, open * 2.4), r = Math.max(0, (open - .25) / .75), up = Math.sin(Math.min(1, r) * Math.PI) * .16; win.position.y = -.24 * w; win.visible = w < .98; roof.position.set(0, up + .03 * Math.min(1, r * 4) - r * r * .05, -1.02 * r * r * (3 - 2 * r)); roof.rotation.x = -.09 * r; } };
  gfx.hero = c; return c;
}

/* ---------- people ---------- */
const NPCU = { uWetMe: { value: 0 } }, clips = {};
function clip(n) { if (clips[n]) return clips[n]; const c = A[n].animations[0].clone(); c.tracks = c.tracks.filter(t => !/^RootNode|Footsteps|MotionExtraction/.test(t.name)); return clips[n] = c; }
export function person(name) {
  const g = new T.Group(), r = skClone(A[name].scene); g.add(r); const f = /Female/.test(name);
  r.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (/glasses/.test(o.material.name)) { o.material.color.set(0x111111); o.material.map = null; } register(o.material, /head|body/.test(o.material.name) ? { human: { kind: 'npc', u: NPCU } } : {}); });
  const mx = new T.AnimationMixer(r), sit = mx.clipAction(clip('f_sit_chair_idle_neutral_01')), walk = mx.clipAction(clip(f ? 'f_walk_neutral' : 'm_walk_neutral')), idle = mx.clipAction(clip('f_idle')); walk.play(); idle.play(); sit.play(); idle.weight = sit.weight = 0; const B = {}; r.traverse(o => { if (o.isBone || /^Bip01/.test(o.name)) B[o.name.replace(/^Bip01_?/, '') || 'root'] = o; });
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
export function defineKinds() {
  if (kinds.oak) return;
  const lod = f => ['L0', 'L1'].map(n => parts(node(f, n), A[f].scene));
  const K = (n, levels, dist, cap, shadow = levels.map(() => true)) => { kinds[n] = { items: [], dist, sets: levels.map((ps, l) => ps.map(p => { const m = new T.InstancedMesh(p.geo, p.mat, cap[l]); m.count = 0; m.frustumCulled = false; m.castShadow = shadow[l]; m.receiveShadow = true; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.setColorAt(0, new T.Color(1, 1, 1)); scene.add(m); return m; })), cap }; };
  for (const [n, f] of [['oak', 'island_tree_02'], ['fir', 'fir_sapling']]) { const l = lod(f); K(n, [...l, impostor(l[0])], [17, 62, 420], [40, 260, 2600]); }
  { const l = lod('shrub_02'); K('shrub', l, [13, 95], [60, 900], [true, true]); } { const l = lod('shrub_03'); K('flower', l, [10, 48], [160, 900], [false, false]); }
  const rs = A.rock_moss_set_01.scene; for (let i = 1; i <= 6; i++) { const o = rs.getObjectByName('rock_moss_set_01_rock0' + i); const ps = parts(o, rs), b = new T.Box3(); ps.forEach(p => { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox); }); ps.forEach(p => p.geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y - (b.max.y - b.min.y) * .35, -(b.min.z + b.max.z) / 2)); K('rock' + i, [ps], [130], [90]); } K('boulder', [prop('boulder_01')], [150], [60]);
}
const q = new T.Quaternion(), e = new T.Euler(), P = new T.Vector3(), S = new T.Vector3();
export function scatter(kind, x, y, z, s, ry = Math.random() * 6.283, tint = 1, sy = 1) { P.set(x, y, z); S.set(s, s * sy, s); q.setFromEuler(e.set(0, ry, 0)); kinds[kind].items.push({ x, z, m: new T.Matrix4().compose(P, q, S), c: new T.Color(tint, tint, tint) }); dirty = true; }
/* ---------- culling: every instanced prop, plant and building part is tested against the view, distance and its level of detail ---------- */
const groups = [], fr = new T.Frustum(), pm = new T.Matrix4(), sp = new T.Sphere(), dir = new T.Vector3(), d0 = new T.Vector3(); let lastT = -9;
// plain instancing for man-made props, one InstancedMesh per material
export function instance(ps, mats, o = {}) {
  if (!mats.length) return; const box = new T.Box3(); ps.forEach(p => { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }); const c = box.getCenter(new T.Vector3()), r0 = box.getSize(new T.Vector3()).length() / 2;
  const n = mats.length, pos = new Float32Array(n * 4), src = new Float32Array(n * 16), v = new T.Vector3(); mats.forEach((m, i) => { m.toArray(src, i * 16); v.copy(c).applyMatrix4(m); const r = r0 * m.getMaxScaleOnAxis(); pos.set([v.x, v.y, v.z, r], i * 4); });
  const ms = ps.map(p => { const m = new T.InstancedMesh(p.geo, p.mat, n); m.frustumCulled = false; m.castShadow = o.shadow !== false; m.receiveShadow = true; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceMatrix.array.set(src); (o.parent || scene).add(m); return m; });
  groups.push({ ms, n, pos, src, far: o.far || Math.max(70, r0 * 95), key: -1 });
}
// call every frame; does real work only after the camera moved or turned. `k` scales draw distances (indoors, weak devices)
export function cull(cam, x, z, k = 1, now = 0) {
  cam.getWorldDirection(dir); if (!dirty && now - lastT < 1 && Math.hypot(x - lastX, z - lastZ) < 1.6 && dir.dot(d0) > .9985 && now - lastT < .8) return; lastX = x; lastZ = z; lastT = now; dirty = false; d0.copy(dir);
  pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
  for (const g of groups) { let c = 0, key = 0; const P = g.pos, far = g.far * k, A = g.ms[0].instanceMatrix.array; for (let i = 0; i < g.n; i++) { const j = i * 4, dx = P[j] - x, dz = P[j + 2] - z, r = P[j + 3], d = Math.sqrt(dx * dx + dz * dz) - r; if (d > far) continue; sp.center.set(P[j], P[j + 1], P[j + 2]); sp.radius = r + (d < 45 ? 13 : 4); if (!fr.intersectsSphere(sp)) continue; key = (key * 31 + i + 1) | 0; const a = c * 16, b = i * 16; for (let q = 0; q < 16; q++) A[a + q] = g.src[b + q]; c++; }
    if (key === g.key) continue; g.key = key; for (const m of g.ms) { if (m !== g.ms[0]) m.instanceMatrix.array.set(A.subarray(0, c * 16)); m.count = c; m.visible = c > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, c * 16); m.instanceMatrix.needsUpdate = true; } }
  for (const n in kinds) { const K = kinds[n], cnt = K.cnt ??= K.sets.map(() => 0); cnt.fill(0); for (const i of K.items) { const d = Math.hypot(i.x - x, i.z - z); let l = -1; for (let q = 0; q < K.dist.length; q++) if (d < K.dist[q] * k) { l = q; break; } if (l < 0) continue; const h = i.h ??= i.m.elements[5] * 1.6 + 1; sp.center.set(i.x, h * .5, i.z); sp.radius = h + (d < 45 ? 12 : 4); if (!fr.intersectsSphere(sp)) continue; while (l < cnt.length && cnt[l] >= K.cap[l]) l++; if (l >= cnt.length) continue; const s = K.sets[l], c = cnt[l]++; for (let q = 0; q < s.length; q++) { s[q].setMatrixAt(c, i.m); s[q].setColorAt(c, i.c); } }
    K.sets.forEach((ms, l) => { const c = cnt[l]; for (const m of ms) { m.count = c; m.visible = c > 0; if (!c) continue; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, c * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, c * 3); m.instanceColor.needsUpdate = true; } }); }
}
