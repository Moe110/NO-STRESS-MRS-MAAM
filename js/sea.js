// The undersea world. Nothing here is downloaded before the first dive. While she is down there the town is taken off the stage
// and its share of the graphics memory is given back; on the way home the sea is thrown away and the town returns.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { scene, camera, renderer, gfx, FX } from './gfx.js';
import { U, QUAL } from './materials.js';
import { sky } from './sky.js';
import { save, keep } from './save.js';
import { noise, rain as rainSound, listen } from './audio.js';
import { talking } from './bubbles.js';
import { updatePuffs } from './puffs.js';
import { makeGrid } from './seagrid.js';
import { SEA, FOG, TOP, repaint, makeDome, makeBubbles, helmet, shadows, curtain } from './seakit.js';
import { seaTexture, bakedLight, dropTexture } from './sealook.js';
import { makeLife } from './sealife.js';
import { makeBoat } from './seaboat.js';
import { blubs, boing, land, rise, deep } from './seasound.js';
import { cue, moment } from './seaaudio.js';
import { outline } from './seaink.js';
import { HOMES, EXTRAS } from './seahomes.js';
import { makeGates } from './seagates.js';
import { bubble } from './bubbles.js';

const R = Math.random, PI = Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), OZ = 3000, UPY = [0, 15.4 * .42, 34.35 * .42];
// file, name on screen, where she starts (x, z, heading), storeys: [height, x0, z0, x1, z1, cell, start], ceiling, camera distance
const SOLID = [[-58, -40, -42, -28], [-107, -20, -83, 1], [-64, -9, -45, 7], [-29, -7, -15, 12], [-1, -13, 20, 10], [-9.4, -29.2, -5, -23.4], [-5, -38, 6, -28], [68, -12, 74, -6], [55, -20, 62, -14], [40.5, -29.5, 50.5, -19.5], [122, 18, 198, 86]]; // the buildings in town: the only things there that cannot be walked through
const ZONES = {
  town: { f: 'sea_town', name: 'Bikini Bottom', at: [-3, -14, -.6], dist: 6.8, floors: [[undefined, -130, -130, 205, 120, .5]] },
  diner: { f: 'sea_diner', name: 'The Krusty Krab', at: [16.5, -26, PI], dist: 5.6, dry: 1, top: 7, floors: [[0, 0, -46, 32, -14, .16]] },
  house: { f: 'sea_house', name: 'SpongeBob\'s house', at: [1.6, 2.6, -PI / 2], dist: 4.6, dry: 1, top: 4.7, floors: [[UPY[0], -14, -15, 9, 9, .12, [1, 3]], [UPY[1], -14, -15, 9, 9, .12, [-7, -9]], [UPY[2], -14, -15, 9, 9, .12, [-2, -2]]] },
  bucket: { f: 'sea_chum', name: 'The Chum Bucket', at: [-13.2, .6, PI / 2], dist: 4.6, dry: 1, top: 6, floors: [[0, -15.6, -6.6, 15, 7.6, .14]] },
  // these two are built in seahomes.js
  studio: { name: 'Squidward\'s house', at: [0, 1.5, PI], dist: 4.9, dry: 1, top: 3.9, floors: [[0, -6, -6, 6, 6, .12], [UPY[1], -6, -6, 6, 6, .12, [2.4, 1.6]]] },
  cave: { name: 'Under Patrick\'s rock', at: [.4, 1.3, PI], dist: 4.6, dry: 1, top: 3.2, floors: [[0, -6.4, -6.4, 6.4, 6.4, .12]] },
};
const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), files = {}; const file = n => files[n] ??= L.loadAsync('assets/models/' + n + '.glb').then(g => { repaint(g.scene, n); return g; }).catch(e => { delete files[n]; throw e; });
const texOf = m => { const l = []; for (const k in m) if (m[k]?.isTexture) l.push(m[k]); if (m.uniforms) for (const k in m.uniforms) if (m.uniforms[k]?.value?.isTexture) l.push(m.uniforms[k].value); return l; };
const scrap = root => root.traverse(o => { if (!o.geometry) return; o.geometry.dispose(); o.dispose?.(); o.skeleton?.dispose?.(); for (const m of [o.material].flat()) { if (m.userData.keep) continue; for (const t of texOf(m)) { t.dispose(); t.source?.data?.close?.(); } m.dispose(); } });

export function makeSea(G) {
  const { P, me, say } = G; let on = false, busy = false, zone = null, zid = '', grids = [], root = null, attic = null, oldSky = null, rays = 0, dome, bub, shad, life, hum = 6; const pals = [], items = [], S = { items, on: () => on, get id() { return zid; }, get root() { return root; }, get bub() { return bub; }, get shad() { return shad; }, get life() { return life; }, get grid() { return grid(P.y); }, OZ, UPY, file, pals, beside: (o, i) => beside(o, i) }, boat = S.boat = makeBoat(G, S); S.gates = makeGates(G, S); S.room = {};
  const grid = (y = 0) => { let b = grids[0]; for (const g of grids) if (g.o.y !== undefined && g.o.y <= y + 1) b = g; return b; };
  /* ---------- what the game asks about the place ---------- */
  const away = S.away = { items, get dist() { return boat.on ? 9.2 : zone.dist; }, get ride() { return boat.on; }, get rush() { return Math.abs(boat.b.v); }, get quat() { return boat.quat; }, drive: dt => boat.drive(dt), out: () => boat.out(true), call: () => boat.call(), get near() { return zone.dry ? .9 : 2.3; }, name: () => (zid === 'house' ? ['SpongeBob\'s house', 'The bedroom upstairs', 'The library'][grids.indexOf(grid(P.y))] : zid === 'studio' && grids.indexOf(grid(P.y)) ? 'The gallery upstairs' : zone.name),
    ground: (x, z, y) => grid(y).ground(x, z - OZ), edge: (x, z, y) => grid(y).edge(x, z - OZ), clear: (x, y, z, dx, dy, dz, far) => { let d = grid(P.y).clear(x, y, z - OZ, dx, dy, dz, far); if (zone.top && dy > 0) d = Math.min(d, Math.max(.5, (grid(P.y).o.y + zone.top - y) / dy)); return d; }, get move() { return zone.dry ? null : move; }, frame, home: () => leave(), menu: () => life.menu(), mini, key: k => life.key?.(k) };

  // her steps out in the open: she slips round a building instead of stopping at it, and swims up over anything too high to step on
  let ouch = -99; const way = { side: 1, t: 0 }; function move(q, dx, dz, dt, want = Math.atan2(dx, dz)) { // want: where the player points, which is not yet where she faces
    const d = Math.hypot(dx, dz), g = grid(q.y), x = q.x, z = q.z - OZ; if (g.edge(x, z) && g.room(x, z) < .3) { const f = g.free(x, z); q.x = f[0]; q.z = f[1] + OZ; return d; } const open = g.room(x + dx, z + dz) >= .6, [X, Z, h, hit] = g.slide(x, z, open ? Math.atan2(dx, dz) : want, d, .6, way, dt); if (hit) q.h = h; if (hit > .93 && q.v > 3.4 && gfx.t - ouch > 14) { ouch = gfx.t; q.v = 0; moment('leg'); me.express('oops', 2); bubble('her', ['my knee! who parked a building here', 'ow. that was solid', 'my knee is fine. my pride is not'][R() * 3 | 0], v => v.set(P.x, P.y + 1.98, P.z), { cls: 'pop', life: 3 }); bub.burst(q.x, q.y + 1, q.z, 14, .5); }
    if (Math.max(g.ground(X, Z), g.ground(X + Math.sin(h) * .2, Z + Math.cos(h) * .2)) > q.y + .4) { q.vy = Math.max(q.vy, 3.4); return d; } q.x = X; q.z = Z + OZ; return d;
  }

  /* ---------- the town leaves the stage ---------- */
  const drawn = o => { let r = false; o.traverse(c => { if (c.isMesh || c.isPoints || c.isLine || c.isSprite) r = true; }); return r; };
  function detach() {
    attic = { all: [...scene.children], out: [] }; const stay = new Set([me.g]); scene.children = scene.children.filter(o => { if (o.isLight || o.isCamera || stay.has(o) || !drawn(o)) return true; attic.out.push(o); return false; }); for (const o of attic.out) o.parent = null;
    // hand back the memory of everything that is only used up there; three.js uploads it again when it is next drawn
    const g1 = new Set(), t1 = new Set(); me.g.traverse(o => { if (o.geometry) { g1.add(o.geometry); [o.material].flat().forEach(m => texOf(m).forEach(t => t1.add(t))); } }); const spare = o => { if (o.geometry && !g1.has(o.geometry)) { g1.add(o.geometry); o.geometry.dispose(); } if (o.material) for (const m of [o.material].flat()) for (const t of texOf(m)) { if (t1.has(t) || t.isRenderTargetTexture || t.isCubeTexture || t.isData3DTexture || !t.image || t.mapping === T.EquirectangularReflectionMapping) continue; t1.add(t); t.dispose(); } }; for (const o of attic.out) o.traverse(spare);
  }
  function attach() { const now = scene.children, was = new Set(attic.all); scene.children = [...attic.all, ...now.filter(o => !was.has(o))]; for (const o of attic.out) o.parent = scene; attic = null; }

  /* ---------- light under water ---------- */
  function seaLight(v) { if (v) { oldSky = gfx.setSky; oldSky({ dir: SEA.sun.value, col: new T.Color(0xf2fff2), I: 3.1, env: .85, night: false, hemi: 1.0, hemiC: new T.Color(0xa8ecf2), fog: FOG, fogFar: 170, sky: TOP, expo: 1.6, expoIn: 1.6 }); gfx.setSky = () => {}; rays = FX.godrays; FX.godrays = 0; } else if (oldSky) { gfx.setSky = oldSky; oldSky = null; FX.godrays = rays; sky.refresh(); } }

  /* ---------- places ---------- */
  function measure() { const o = zone; root.updateMatrixWorld(true); const pick = f => { const l = []; for (const n of root.children) if (f(n.name)) n.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position, q = m.matrixWorld.elements.slice(); q[14] -= OZ; l.push([p.array.length === p.count * 3 ? p.array : flat(p), m.geometry.index?.array || Uint32Array.from({ length: p.count }, (_, i) => i), q]); }); return l; }; const flat = p => { const a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { a[i * 3] = p.getX(i); a[i * 3 + 1] = p.getY(i); a[i * 3 + 2] = p.getZ(i); } return a; }, town = zid === 'town', floor = pick(n => (town ? /ground|plat/.test(n) : true)), solid = pick(n => (town ? !/ground|plat/.test(n) : n !== 'doors'));
    grids = o.floors.map(([y, x0, z0, x1, z1, cell, s]) => makeGrid({ floor, solid }, { y, x0, z0, x1, z1, cell, starts: [s || o.at], ...(town ? { only: SOLID, climb: 1e3 } : {}) })); }
  async function open(id, at) {
    seaTexture(); const made = HOMES[id], [g] = made ? [{ scene: new T.Group() }] : await Promise.all([file(ZONES[id].f), bakedLight(id)]); boat.leave(); if (root) { life.clear(); scene.remove(root); scrap(root); if (zone.f) delete files[zone.f]; } S.room = {}; if (made) made(g.scene, S.room); else EXTRAS[id]?.(g.scene, S.room); zone = ZONES[id]; zid = id; root = g.scene; root.position.z = OZ; root.updateMatrixWorld(true); root.traverse(o => { o.matrixAutoUpdate = false; }); scene.add(root); measure(); { const ink = outline(root, m => { let q = m; while (q.parent !== root) q = q.parent; return id === 'town' ? q.name === 'build' : id === 'house' ? q.name !== 'floor' : id !== 'diner' ? !m.userData.thin : q.name === 'extra' || !QUAL.low && !/mat7/.test(m.material.name); }); if (ink) { root.add(ink); ink.updateMatrixWorld(true); } } items.length = 0; await life.fill(id); if (id === 'town') { await Promise.race([boat.load().catch(e => console.error(e)), new Promise(r => setTimeout(r, 7000))]); boat.enter(); if (!boat.g) boat.load().then(() => { if (on && zid === 'town' && !boat.g?.parent) boat.enter(); }).catch(() => {}); } deep(true, zone.dry);
    const [x, z, h] = at || zone.at, q = grids[0].free(x, z); P.x = q[0]; P.z = q[1] + OZ; P.y = grids[0].ground(q[0], q[1]); P.h = h; P.v = P.vy = 0; G.camYaw = h + PI; G.camPitch = zone.dry ? .22 : .26; G.auto = null; pals.forEach((o, i) => beside(o, i)); SEA.caus.value = zone.dry ? .35 : 1; SEA.lit.value.setRGB(1.3, 1.26, 1.16).multiplyScalar(zone.dry ? 1.22 : 1); SEA.dim.value.setRGB(.56, .74, .86).multiplyScalar(zone.dry ? 1.35 : 1);
    // every new shader is made while the bubbles cover the screen
const hero = gfx.hero; gfx.hero = null; /* the cars and their mirrors stay at home */ const all = gfx.compile(); gfx.hero = hero; scene.traverse(o => { if (o.material?.map?.image) renderer.initTexture(o.material.map); }); await Promise.race([all, new Promise(r => setTimeout(r, 12000))]);
  }
  // a ray straight down onto the real floor: feet are set to what it hits, the measured grid only says where to look
  const caster = new T.Raycaster(), down = new T.Vector3(0, -1, 0); S.floorAt = (x, z, y) => { caster.set(v.set(x, y + .7, z + OZ), down); caster.far = 1.4; let b = null; for (const o of root.children) { if (o.name === 'ink' || zid === 'town' && !/ground|plat/.test(o.name)) continue; for (const h of caster.intersectObject(o, true)) if (h.face && Math.abs(h.face.normal.y) > .5 && (b === null || Math.abs(h.point.y - y) < Math.abs(b - y))) b = h.point.y; } return b !== null && Math.abs(b - y) < .35 ? b : y; };
  const tick = n => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
  // walk through a door down there: only one place is in memory at a time
  async function go(id, at, c = {}) { if (busy) return; busy = true; boat.out(true); G.lock = true; G.closeAll(); pops(); if (G.sitting) G.stand(); try { if (c.card) setTimeout(() => cue(c.cue || 'card', undefined, { gap: 0 }), 1050); await curtain(async () => { await open(id, at); await tick(3); }, c.title || ZONES[id].name, c.card); say(id === 'town' ? 'back outside, where the bubbles are' : away.name()); } catch (e) { console.error(e); say('the way is blocked by a very stubborn bubble. try again in a moment'); } G.lock = false; busy = false; }
  // time passes, but she stays where she is
  async function skip(text, sound, title) { if (busy) return; busy = true; G.lock = true; G.closeAll(); setTimeout(() => cue(sound, undefined, { gap: 0 }), 1050); await curtain(() => tick(3), title, text); G.lock = false; busy = false; }
  // up and down inside the house
  function floor(i, x, z) { G.fade(() => { const g = grids[i], q = g.free(x, z); P.x = q[0]; P.z = q[1] + OZ; P.y = g.ground(q[0], q[1]); P.v = P.vy = 0; pals.forEach((o, k) => beside(o, k)); }, 350); }
  const pops = () => { blubs(6, .05); noise(1.1, .1, 300, 900, .8); moment('enter'); };

  /* ---------- there and back ---------- */
  async function enter() {
    if (on || busy) return; if (G.driving) G.exitCar(); if (G.sitting) G.stand(); busy = true; G.lock = true; G.closeAll(); pops(); const back = [P.x, P.y, P.z, P.h]; let ok = true;
    try { await curtain(async tell => {
      try { seaTexture(); await Promise.all([file('sea_town'), bakedLight('town')]); } catch (e) { ok = false; console.error(e); tell('no signal down there'); await new Promise(r => setTimeout(r, 900)); return; }
      dome ??= makeDome(); bub ??= makeBubbles(); shad ??= shadows(48); life ??= makeLife(G, S, { go, floor, leave }); detach(); scene.add(dome, bub.g, shad.m); on = true; S.back = back; seaLight(true); P.y = 0; P.z = OZ; G.stopClimb(); hats(); call(); G.away = away; document.body.classList.add('sea'); tell('Mind the bubbles'); await open('town'); await tick(4);
    }, 'Hold your breath'); } catch (e) { console.error(e); if (on) { surface(); } ok = false; }
    G.lock = false; busy = false; if (ok) { life.hello(); } else say('the sea is out of reach right now. check the connection and try again');
  }
  function surface() { boat.leave(); boat.end(); deep(false); life?.clear(); G.away = null; on = false; document.body.classList.remove('sea'); for (const p of pals) p.off(); pals.length = 0; hat?.removeFromParent(); hat && scrapHat(hat); hat = null; for (const o of [root, dome, bub?.g, shad?.m]) if (o) scene.remove(o); if (root) { scrap(root); root = null; } life?.end(); for (const k in files) { files[k].then(g => scrap(g.scene)).catch(() => {}); delete files[k]; } for (const o of [dome, bub?.g, shad?.m]) if (o) scrap(o); dome = bub = shad = null; dropTexture(); attach(); seaLight(false); const [x, y, z, h] = S.back; P.x = x; P.y = y; P.z = z; P.h = h; P.v = P.vy = 0; G.camYaw = h + PI; items.length = 0; me.pose = ''; }
  async function leave() { if (!on || busy) return; busy = true; G.lock = true; boat.out(true); G.closeAll(); pops(); if (G.sitting) G.stand(); await curtain(async () => { surface(); await tick(8); }, 'Home, one bubble at a time'); G.lock = false; busy = false; keep(); say('back on dry land. your hair is, somehow, perfect'); }

  /* ---------- who comes along ---------- */
  let hat = null; const v = new T.Vector3(), scrapHat = h => h.traverse(o => o.geometry?.dispose());
  const PEOPLE = { leka: () => G.leka?.o?.p, moe: () => G.family?.moe?.p, };
  const hats = () => { hat = helmet(.215); scene.add(hat); };
  const SIZE = { dog: [.2, .05, .02], cat: [.115, .02, .02], bunny: [.12, .05, .0], turtle: [.062, .0, .02], hamster: [.075, .01, .01] };
  function call() { for (const id of save.sea.with) { const pet = G.pets.find(p => p.name === id); if (pet) { const c = pet.c, g = pet.g, [r, up, fw] = SIZE[pet.kind], h = helmet(r, 0x9fd8c8), old = [g.position.clone(), g.rotation.y, pet.y, pet.task, g.visible]; pet.task = null; scene.add(g, h); g.visible = true; pals.push({ id, g, h, r, up, fw, x: 0, y: 0, z: 0, h0: 0, v: 0, gap: .75 + r, slow: { turtle: 1.4, hamster: 2 }[pet.kind] || 5, head: c.bones.head, move(dt, o) { pet.y = o.y; g.position.set(o.x, o.y, o.z); g.rotation.y = o.h0; pet.h = o.h0; c.update(dt, o.v, o.v < .1 ? v.set(P.x, P.y + 1.4, P.z) : null, 0); }, off() { scene.remove(g, h); scrapHat(h); g.position.copy(old[0]); g.rotation.y = old[1]; pet.y = old[2]; pet.task = old[3]; g.visible = old[4]; pet.v = 0; } }); continue; }
      if (id === 'az') { const F = G.family, a = F.az; a.away = .001; if (!F.kid) F.stepAz(.016, 0); const k = F.kid; if (!k) { a.away = 0; continue; } const h = helmet(.2, 0xffd27a), was = [a.x, a.y, a.z, a.h, k.g.visible]; k.g.visible = true; scene.add(k.g, h); pals.push({ id, g: k.g, h, r: .2, up: .07, fw: .01, x: 0, y: 0, z: 0, h0: 0, v: 0, gap: .9, slow: 3.2, person: 1, head: k.bones.head, move(dt, o) { a.x = o.x; a.y = o.y; a.z = o.z; a.h = o.h0; a.away = o.v + .001; F.stepAz(dt, SEA.t.value); k.g.position.y = o.y + Math.abs(Math.cos(a.ph)) * .012; }, off() { scene.remove(k.g, h); scrapHat(h); a.away = 0; [a.x, a.y, a.z, a.h] = was; a.path = []; k.g.visible = was[4]; } }); continue; }
      const q = PEOPLE[id]?.(); if (!q?.B?.Head || !q.g) continue; const g = q.g, h = helmet(id === 'moe' ? .26 : .2, id === 'moe' ? 0x7fb0e0 : 0xd9a8e8), was = [g.visible, q.seated, g.position.clone(), g.rotation.y]; q.seated = 0; g.visible = true; scene.add(g, h); pals.push({ id, g, h, sit(v) { q.seated = v; }, r: .2, up: .1, fw: .02, x: 0, y: 0, z: 0, h0: 0, v: 0, gap: 1.15, slow: 5, person: 1, head: q.B.Head, move(dt, o) { g.position.set(o.x, o.y, o.z); g.rotation.y = o.h0; q.update(dt, Math.min(1, o.v), clamp(o.v / 1.35, .6, 2.6)); }, off() { scene.remove(g, h); scrapHat(h); g.visible = was[0]; q.seated = was[1]; g.position.copy(was[2]); g.rotation.y = was[3]; } }); } }
  // next to her, on free ground
  function beside(o, i) { const g = grid(P.y); for (let k = 0; k < 20; k++) { const a = P.h + PI + (i % 2 ? 1 : -1) * (.5 + i * .35) + k * .5, r = .9 + (i >> 1) * .5 + k * .05, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; if (!g.edge(x, z - OZ)) { o.x = x; o.z = z; break; } if (k === 19) { o.x = P.x; o.z = P.z; } } o.y = g.ground(o.x, o.z - OZ); o.h0 = P.h; o.v = 0; o.vy = 0; trail.length = 0; }
  const trail = []; let tx = 0, tz = 0;
  function follow(dt) {
    if (boat.on) { boat.carry(dt, o => put(o.h, o.head, o.up, o.fw, o.h0)); trail.length = 0; return; }
    if (Math.hypot(P.x - tx, P.z - tz) > .25) { trail.unshift([P.x, P.z]); tx = P.x; tz = P.z; if (trail.length > 160) trail.pop(); } const g = grid(P.y); let back = .5;
    pals.forEach((o, i) => { back += o.gap; const q = trail[Math.min(trail.length - 1, Math.round(back / .25))], dP = Math.hypot(P.x - o.x, P.z - o.z); if (dP > 24 || Math.abs(P.y - o.y) > 5) beside(o, i); let want = 0; if (q && (P.v > .2 || dP > back + .8)) { const s = (i % 2 ? 1 : -1) * .42, qx = q[0] + Math.cos(P.h) * s, qz = q[1] - Math.sin(P.h) * s, ok = !g.edge(qx, qz - OZ), X = ok ? qx : q[0], Z = ok ? qz : q[1], dx = X - o.x, dz = Z - o.z, d = Math.hypot(dx, dz); if (d > .15) { want = Math.min(o.slow, d * 2.2 + .3, d / dt); o.h0 += wrap(Math.atan2(dx, dz) - o.h0) * Math.min(1, dt * 7); const st = o.v * dt, nx = o.x + dx / d * Math.min(st, d), nz = o.z + dz / d * Math.min(st, d); if (!g.edge(nx, nz - OZ)) { o.x = nx; o.z = nz; } else if (!g.edge(nx, o.z - OZ)) o.x = nx; else if (!g.edge(o.x, nz - OZ)) o.z = nz; else if (dP > 5) beside(o, i); } } else if (dP < 5) o.h0 += wrap(Math.atan2(P.x - o.x, P.z - o.z) - o.h0) * Math.min(1, dt * 2.5);
      o.v += (want - o.v) * (1 - Math.exp(-dt * 6)); const fy = g.ground(o.x, o.z - OZ); if (o.y <= fy + .02) { o.y += (fy - o.y) * Math.min(1, dt * 14); o.vy = 0; if (P.vy > 1.5 && R() < dt * 3 * (1 + i % 2)) { o.vy = 2 + R(); o.y += .04; } } else { o.vy -= 2.7 * dt; o.y = Math.max(fy, o.y + o.vy * dt); } o.move(dt, o); put(o.h, o.head, o.up, o.fw, o.h0); shad.add(o.x, fy, o.z, clamp((o.person ? .42 : o.r * 1.9) - (o.y - fy) * .1, .1, .6)); if (R() < dt * 1.1) bub.add(o.h.position.x, o.h.position.y + o.r * .8, o.h.position.z, .012 + R() * .022, .6, 2.4); }); }
  // the glass sits over the head, wherever the body puts it, and follows its turn a little
  function put(h, head, up, fw, yaw) { head.updateWorldMatrix(true, false); v.setFromMatrixPosition(head.matrixWorld); h.position.set(v.x + Math.sin(yaw) * fw, v.y + up, v.z + Math.cos(yaw) * fw); h.rotation.y = yaw; }

  /* ---------- every frame ---------- */
  let puff = 0, wasAir = false, gurg = 0;
  function frame(dt, t) {
    SEA.t.value = gfx.t; U.uRain.value = 0; rainSound(0, true); gfx.indoor = false; gfx.up = false; gfx.lvl = undefined; listen(P.x, P.y + 1.4, P.z, G.camYaw + PI, .3); SEA.me.value.set(P.x, P.y, P.z); shad.begin(); const g = grid(P.y), gy = g.ground(P.x, P.z - OZ);
    if (hat) put(hat, me.B.Head, .1, .025, P.h); if (!boat.on) shad.add(P.x, gy, P.z, clamp(.44 - (P.y - gy) * .09, .14, .44));
    // bubbles: a slow stream from the helmet, a flurry behind a run, a burst on a jump
    puff -= dt * (1 + P.v * 1.6); if (puff < 0 && hat) { puff = .42 + R() * .5; bub.add(hat.position.x, hat.position.y + .2, hat.position.z, .014 + R() * .026, .65, 2.8); if (P.v > 1.6) bub.add(P.x - Math.sin(P.h) * .2, P.y + .1 + R() * .5, P.z - Math.cos(P.h) * .2, .012 + R() * .03, .5, 1.8, -Math.sin(P.h) * .5, -Math.cos(P.h) * .5); } const air = !boat.on && P.y > gy + .06, up = air && P.vy > 3; if (up && (gurg -= dt) < 0) { gurg = .28; if (wasAir) rise(); bub.burst(P.x, P.y, P.z, 4, .3); } if (air && !wasAir && P.vy > 1) { bub.burst(P.x, P.y + .1, P.z, 16, .5); boing(); } if (!air && wasAir && !boat.on) land(); if (air && R() < dt * 16) bub.add(P.x + (R() - .5) * .3, P.y + R() * .5, P.z + (R() - .5) * .3, .012 + R() * .025, .35, 1.7); wasAir = air;
    if ((hum -= dt) < 0) { hum = 5 + R() * 9; blubs(2 + (R() * 3 | 0), .02); }
    follow(dt); boat.still(dt); life.update(dt, t, talking); shad.end(); bub.update(dt, zone.dry); updatePuffs(dt);
  }
  /* ---------- the small round map ---------- */
  let pic = null, pid = ''; function mini(g, W) { const m = grid(P.y); if (pid !== zid + grids.indexOf(m)) { pid = zid + grids.indexOf(m); pic ??= document.createElement('canvas'); pic.width = m.nx; pic.height = m.nz; const x = pic.getContext('2d'), d = x.createImageData(m.nx, m.nz); for (let i = 0; i < m.nx * m.nz; i++) { const ok = m.ok[i], h = clamp((m.hgt[i] + 3) * 5, 0, 60), c = m.wall[i] ? [246, 214, 150] : ok ? [120 + h, 190 + h * .7, 190 + h * .5] : [34, 104, 128]; d.data.set([...c, 255], i * 4); } x.putImageData(d, 0, 0); }
    const s = (zone.dry ? 7 : 1.5) * m.o.cell, k = s / m.o.cell, X = x => (x - P.x) * k + W / 2, Z = z => (z - P.z + OZ) * k + W / 2; g.fillStyle = '#22687f'; g.fillRect(0, 0, W, W); g.imageSmoothingEnabled = true; g.drawImage(pic, X(m.o.x0), Z(m.o.z0), m.nx * s, m.nz * s); for (const o of life.marks()) { let x = X(o[0]) - W / 2, y = Z(o[1]) - W / 2; const d = Math.hypot(x, y), r = W / 2 - 12; if (d > r) { if (!o[3]) continue; x *= r / d; y *= r / d; } g.fillStyle = o[2]; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(x + W / 2, y + W / 2, o[3] ? 8 : 5.5, 0, 7); g.fill(); g.stroke(); } if (boat.g?.parent && !boat.on) { g.fillStyle = '#ff5a4a'; g.strokeStyle = '#fff'; const x = X(boat.b.x), y = Z(boat.b.z); g.beginPath(); g.roundRect(x - 6, y - 9, 12, 18, 5); g.fill(); g.stroke(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(W / 2, W / 2, 7, 0, 7); g.fill(); g.strokeStyle = 'rgba(20,17,15,.7)'; g.stroke(); }
  Object.assign(S, { enter, leave, go, skip, grids: () => grids, busy: () => busy }); return S;
}
