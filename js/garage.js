// Her garage beside the mansion and the cars in it. The room is "Brutalist Interior" by vslite with a doorway cut into it; the outside, the lamps and the
// Egyptian plates are made here. The cars are fetched one by one when she comes near; see CREDITS.md for who made them.
import * as T from 'three';
import { scene, renderer, addMover, vLight, gfx } from './gfx.js';
import { register, paintMat, scanMat, U, QUAL } from './materials.js';
import { A, bake, fetchModel, prop } from './assets.js';
import { Bag, mat, glow, canvas, texM, label } from './kit.js';
import { plateTex } from './porsche.js';
import { save, keep } from './save.js';
import { sky } from './sky.js';
import { ui, tile } from './ui.js';
import { GAR, inGar, garY } from './garplan.js';

const PI = Math.PI, V = (x, y, z) => new T.Vector3(x, y, z), D2 = { side: T.DoubleSide };
/* what is special about each car. fp, rp: number plates [y, z, tilt]; hl, tl: head and tail lamps [x, y, z]; eye: the driver's eyes; the rest is for vehicle.js */
export const CARS = {
  laferrari: { name: 'LaFerrari', fp: [.27, 2.362, 0], rp: [.44, -2.362, 0], hl: [.78, .57, 1.76], tl: [.75, .75, -2.2], eye: [.36, .98, .6], spec: { m: 1430, pw: 250000, pull: 10400, top: 42, hcg: .33, tone: 1.12 }, pipe: .5 },
  gtc4: { name: 'GTC4 Lusso', fp: [.375, 2.472, 0], rp: [.565, -2.42, 0], hl: [.68, .7, 2.12], tl: [.72, .82, -2.24], eye: [.38, 1.04, -.4], spec: { m: 1920, pw: 230000, pull: 11600, top: 40, tone: 1.04 }, pipe: .62 },
  aventador: { name: 'Aventador', fp: [.25, 2.435, 0], rp: [.375, -2.35, 0], hl: [.68, .56, 2.02], tl: [.66, .76, -2.27], eye: [.38, .89, .1], spec: { m: 1580, pw: 235000, pull: 10800, top: 41, hcg: .33, tone: 1.08 }, pipe: .35 },
  jesko: { name: 'Jesko', fp: [.31, 2.222, -.08], rp: [.42, -2.28, 0], hl: [.83, .6, 1.86], tl: [.8, .76, -1.92], eye: [.36, .9, .1], spec: { m: 1420, pw: 275000, pull: 10800, top: 44, hcg: .33, tone: 1.02 }, pipe: .12 },
  g63: { name: 'G63 Brabus', fp: [.58, 2.396, 0], rp: [.61, -2.155, 0], hl: [.62, .98, 2.22], tl: [.78, .72, -2.14], eye: [.38, 1.52, 0], spec: { m: 2550, pw: 225000, pull: 14200, top: 32, hcg: .52, tone: .82 }, pipe: .8 },
  maybach: { name: 'Maybach', fp: [.375, 2.742, 0], rp: [.85, -2.64, 0], hl: [.74, .73, 2.52], tl: [.68, .89, -2.54], eye: [.38, 1.17, .1], spec: { m: 2350, pw: 200000, pull: 12600, top: 34, hcg: .42, tone: .78 }, pipe: .6 },
  avanza: { name: 'Avanza', fp: [.42, 2.066, 0], rp: [.85, -1.998, 0], hl: [.56, .67, 2.0], tl: [.67, 1, -2.0], eye: [.36, 1.4, .2], spec: { m: 1100, pw: 74000, pull: 5200, top: 26, hcg: .48, tone: 1.14 }, pipe: .4 } };

/* ---- materials: every car uses the live reflections of the one she drives (the garage paints its own on top), so one set of shaders, made behind the loading screen, does for all ---- */
const std = (c, o) => register(new T.MeshStandardMaterial({ color: c, roughness: .5, ...o })), pane = (c, o) => register(new T.MeshPhysicalMaterial({ color: c, roughness: .03, transparent: true, opacity: o, clearcoat: 1, depthWrite: false, ...D2 }), { drops: 1 });
const kinds = map => ({ matte: std(0xffffff, { vertexColors: true, roughness: .78, ...D2 }), gloss: std(0xffffff, { vertexColors: true, roughness: .24, ...D2 }), metal: std(0xffffff, { vertexColors: true, metalness: 1, roughness: .24, ...D2 }), tex: std(0xffffff, { map, roughness: .5, metalness: .1, alphaTest: .4, ...D2 }) });
const dot = canvas(64, 64, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); q.addColorStop(0, '#fff'); q.addColorStop(.16, 'rgba(255,255,255,.75)'); q.addColorStop(.45, 'rgba(255,255,255,.16)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
const flare = c => { const m = new T.SpriteMaterial({ map: dot, color: c, transparent: true, depthWrite: false, blending: T.AdditiveBlending }); return m; };
const blobT = canvas(64, 128, (g, w, h) => { const im = g.createImageData(w, h), s = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); }; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) im.data[(y * w + x) * 4 + 3] = 215 * s((1 - Math.abs(x / (w - 1) * 2 - 1)) / .42) * s((1 - Math.abs(y / (h - 1) * 2 - 1)) / .2); g.putImageData(im, 0, 0); }), blobM = new T.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
let plateM = null; const plates = env => { plateM ??= plateTex(); return std(0xffffff, { map: plateM, roughness: .4 }); };

/* ---- one car out of its file, with the same handles as the Porsche in porsche.js ---- */
function makeCar(id, file) {
  const S = CARS[id], info = file.scene.userData, W = info.wheels, g = new T.Group(), body = new T.Group(), mid = (W[0][2] + W[2][2]) / 2; g.add(body); let map = null; file.scene.traverse(o => { if (o.isMesh && o.material.map) map = o.material.map; }); if (map) map.anisotropy = 4;
  const factory = new T.Color(...info.paint).getHex(), M = kinds(map), fade = { uGB: { value: new T.Color(0x070709) }, uFade: { value: 0 } }, paint = paintMat(factory, { fade }), glass = pane(0x07090c, .5), dark = std(0x101012, { roughness: .45, metalness: .2, ...D2 }), pm = plates(), mats = [paint, glass, dark, pm, ...Object.values(M)];
  const all = { paint, ...M, glass, red: pane(0x7a0505, .8), amber: pane(0xa8560e, .75) }; mats.push(all.red, all.amber); const wheels = [];
  // colours are stored as square roots, which keeps dark tones smooth in one byte
  for (const o of [...file.scene.children]) { const n = o.name.split('_').pop(), wheel = /^w[fr]_/.test(o.name); if (!all[n]) continue; const c = o.geometry.attributes.color; if (c && !c.done) { const a = new Uint16Array(c.count * 4); for (let i = 0; i < c.count; i++) { for (let k = 0; k < 3; k++) a[i * 4 + k] = c.getComponent(i, k) ** 2 * 65535; a[i * 4 + 3] = 65535; } o.geometry.setAttribute('color', new T.BufferAttribute(a, 4, true)); o.geometry.attributes.color.done = true; }
    if (n === 'paint') { o.updateMatrix(); o.geometry = bake(o, o.matrix); o.position.set(0, 0, 0); o.scale.setScalar(1); } o.material = all[n]; o.receiveShadow = true; o.userData.sh = !/glass|red|amber|tex/.test(n); if (wheel) wheels.push(o); else { o.position.z -= mid; body.add(o); } }
  // the wheels on her right are the same ones, turned round
  const wh = W.map(([x, y, z], i) => { const piv = new T.Group(), sp = new T.Group(), flip = new T.Group(), s = x > 0 ? 1 : -1; piv.position.set(x, y, z - mid); flip.rotation.y = s > 0 ? 0 : PI; for (const o of wheels) if (info.same || (i < 2 ? /^wf/ : /^wr/).test(o.name)) { const k = o.clone(); k.userData.sh = true; flip.add(k); } sp.add(flip); piv.add(sp); g.add(piv); return { piv, sp, front: i < 2, y0: y, x0: Math.abs(x), z0: z - mid, side: s }; });
  for (const [[y, z, rx], back] of [[S.fp, 0], [S.rp, 1]]) { const h = new T.Group(), f = new T.Mesh(new T.BoxGeometry(.38, .198, .014), dark), p = new T.Mesh(new T.PlaneGeometry(.362, .181), pm); h.position.set(0, y, z - mid); h.rotation.set(rx, back ? PI : 0, 0, 'YXZ'); p.position.z = .0085; h.add(f, p); body.add(h); }
  const lamp = (c, x, y, z, k) => { const m = flare(c), l = [1, -1].map(s => { const q = new T.Sprite(m); q.position.set(x * s, y, z - mid); q.scale.setScalar(k); q.visible = false; body.add(q); return q; }); return { m, l }; }, one = (c, x, y, z, k) => { const q = new T.Sprite(flare(c)); q.position.set(x, y, z - mid); q.scale.setScalar(k); q.visible = false; body.add(q); return q; };
  const [hx, hy, hz] = S.hl, [tx, ty, tz] = S.tl, head = lamp(0xfff4e0, hx, hy, hz + .1, .5), tail = lamp(0xff2a18, tx, ty, tz - .06, .34), sig = [1, -1].map(s => [one(0xff8a18, s * (hx + .08), hy - .03, hz + .08, .34), one(0xff8a18, s * (tx + .06), ty, tz - .07, .34)]);
  const blob = new T.Mesh(new T.PlaneGeometry(info.size[0] * 1.16, info.size[2] * 1.1).rotateX(-PI / 2), blobM); blob.position.y = .012; blob.renderOrder = 1; g.add(blob); g.traverse(o => { if (o.isMesh) o.castShadow = !!o.userData.sh; }); scene.add(g); addMover(g);
  mats.forEach(m => { m.envMap = gfx.cubeTex; }); let cur = gfx.cubeTex, lit = -1; const track = (Math.abs(W[0][0]) + Math.abs(W[2][0])) / 2, hw = Math.max(...W.map(w => Math.abs(w[0]))) + .12;
  const c = { id, name: S.name, plain: true, factory, len: info.size[2], wide: hw * 2, tail: info.size[2] / 2, pipe: S.pipe, spec: { ...S.spec, wb: W[0][2] - W[2][2], tr: track * 2, rad: W[2][3], cw: hw, cl: info.size[2] / 2 }, g, body, wh, blob, sw: new T.Group(), paint, mats, open: 0, seat: { x: S.eye[0], y: S.eye[1], z: S.eye[2] - mid },
    setEnv(t) { if (t === cur) return; cur = t; mats.forEach(m => { m.envMap = t; m.needsUpdate = true; }); }, setRims() {}, glow() {}, setRoof() {}, update() {},
    setPaint(col, fin = 0, fd = false) { paint.color.set(col); paint.metalness = [.5, .7, .05, .1][fin]; paint.roughness = [.36, .24, .3, .62][fin]; paint.clearcoat = fin === 3 ? 0 : 1; fade.uFade.value = fd ? 1 : 0; }, setTint(v) { glass.opacity = .3 + v * .7; },
    lights(h, b, l, r) { const k = (h ? 1 : 0) + (b ? 2 : 0) + (l ? 4 : 0) + (r ? 8 : 0); if (k === lit) return; lit = k; for (const q of head.l) q.visible = h; head.m.color.setRGB(3.4, 3.1, 2.6); for (const q of tail.l) q.visible = h || b; tail.m.color.setRGB(b ? 5 : 1.5, b ? .3 : .09, b ? .16 : .05); for (const [s, on] of [[sig[0], l], [sig[1], r]]) for (const q of s) { q.visible = on; q.material.color.setRGB(3.6, 1.4, .12); } } };
  return c;
}

const DEFP = { fin: 0, tint: .42, fade: false };
export function makeGarage(G) {
  const { say, items, world } = G, X = GAR.cx, group = new T.Group(); group.name = 'garage'; save.cars ??= {};
  /* ---- the building ---- */
  const room = A.garage.scene.getObjectByName('room'), rm = register(new T.MeshStandardMaterial({ map: room.material.map, normalMap: room.material.normalMap, emissive: 0xffffff, emissiveMap: room.material.emissiveMap, roughness: .42, metalness: 0, ...D2 }), { epoxy: 1 }); for (const t of [rm.map, rm.normalMap]) t.anisotropy = 8;
  room.material = rm; room.castShadow = room.receiveShadow = true; room.position.set(X, GAR.y - .012, GAR.z1); room.updateMatrix(); room.matrixAutoUpdate = false; group.add(room);
  const con = scanMat('white_stucco', 2.6, .012, { color: 0x8d8c88, flat: true }), steel = mat(.4, .5), pave = scanMat('concrete_pavers_03', 2.2, .03), b = new Bag('garage'), { x0, x1, z0, z1, wall: w, door: d, dh } = GAR, TOP = 4.75, tube = glow(0xfff1dc, 5), warm = glow(0xffd9a0, 1.5);
  // walls, a flat roof that leaves the long skylights open, and a deep frame round the door
  const e = .03, t = w - e; b.box(con, x0 - e - t / 2, 0, (z0 + z1) / 2, t, TOP, z1 - z0 + 2 * w); b.box(con, x1 + e + t / 2, 0, (z0 + z1) / 2, t, TOP, z1 - z0 + 2 * w); b.box(con, X, 0, z0 - e - t / 2, x1 - x0 + .06, TOP, t); for (const s of [-1, 1]) b.box(con, X + s * (d + (13 - d) / 2 + .015), 0, z1 + e + t / 2, 13 - d + .03, TOP, t); b.box(con, X, dh, z1 + e + t / 2, 2 * d, TOP - dh, t);
  const slits = []; { const p = room.geometry.attributes.position, n = room.geometry.attributes.normal, zs = new Set(); let sx0 = 99, sx1 = -99; for (let i = 0; i < p.count; i++) if (p.getY(i) > 4.05 && Math.abs(n.getZ(i)) > .9 && p.getZ(i) < -1 && p.getZ(i) > -31) { zs.add(Math.round(p.getZ(i) * 50) / 50); sx0 = Math.min(sx0, p.getX(i)); sx1 = Math.max(sx1, p.getX(i)); } const l = [...zs].sort((a, b) => a - b); for (let i = 0; i + 1 < l.length; i += 2) slits.push([l[i] + z1, l[i + 1] + z1]); slits.x = [X + sx0, X + sx1]; }
  { const Y = 4.24, H = .16, [a, c] = slits.x; b.box(con, (x0 + a) / 2, Y, (z0 + z1) / 2, a - x0, H, z1 - z0); b.box(con, (c + x1) / 2, Y, (z0 + z1) / 2, x1 - c, H, z1 - z0); let z = z0; for (const [p, q] of [...slits, [z1, z1]]) { if (p > z) b.box(con, (a + c) / 2, Y, (z + p) / 2, c - a, H, p - z); z = q; } }
  for (const s of [-1, 1]) b.box(steel, X + s * (d + .09), GAR.y, z1 + .2, .18, dh, .56, 0x1b1c1e); b.box(steel, X, dh - .02, z1 + .2, 2 * d + .36, .2, .56, 0x1b1c1e); b.box(warm, X, dh - .05, z1 + .4, 2 * d - .3, .03, .06, 0, { still: 1 }); for (const y of [1.55, 3.15]) for (const s of [-1, 1]) b.box(steel, X + s * (d + .36 + (12.9 - d - .36) / 2), y, z1 + w, 12.9 - d - .36, .018, .012, 0x4a4a48);
  b.box(pave, X, -.2, (z1 + 24) / 2 + .2, 2 * d + 1, .2 + .02, 24 - z1 - .4);
  // three lines of light on thin wires
  for (const x of [-8.7, 0, 8.7]) { b.box(tube, X + x, 3.43, 1, .1, .05, 29.6, 0, { still: 1 }); b.box(steel, X + x, 3.48, 1, .16, .05, 29.8, 0x1a1a1c, { still: 1 }); for (let z = -12; z <= 14; z += 6.5) b.bar(steel, [X + x, 3.5, z], [X + x, 3.86, z], .008, 0x1a1a1c, { still: 1 }); }
  /* ---- the bays: four on each side, noses towards the aisle and a little towards the door ---- */
  const ORDER = [['porsche', -1, 10.3], ['laferrari', -1, 3], ['gtc4', -1, -4.3], ['aventador', -1, -11.4], ['g63', 1, 10.3], ['maybach', 1, 3], ['jesko', 1, -4.3], ['avanza', 1, -11.4]], line = mat(.7), TURN = .28;
  for (const s of [-1, 1]) for (const z of [13.7, 6.65, -.65, -7.85]) { const a = s * TURN, L = 6.2; b.box(line, X + s * 9.4, GAR.y + .003, z, L, .006, .09, 0xd8d4c8, { ry: a, still: 1 }); }
  const list = ORDER.map(([id, s, z]) => { const nm = id === 'porsche' ? 'Porsche 911' : CARS[id].name, x = X + s * 9.3; b.card(texM(label(nm, { w: 1024, h: 192, bg: '#15171a', fg: '#efe9dc' }), { lit: .55 }), X + s * 12.965, 2.35, z + .3, 2.4, .45, { ry: -s * PI / 2 }); return { id, name: nm, home: [x, z, s < 0 ? PI / 2 - TURN : -PI / 2 + TURN], x, z, h: 0, y: 0, c: id === 'porsche' ? G.pc : null, col: {}, state: '' }; }), by = Object.fromEntries(list.map(e => [e.id, e]));
  b.card(texM(label('GARAGE', { w: 512, h: 128, bg: '#1b1c1e', fg: '#ffe2b4' }), { lit: 1 }), X, 4.08, z1 + w + .02, 3.4, .72);
  const built = b.build(group); scene.add(group); built.traverse(o => { if (o.isMesh) o.castShadow = o.castShadow && o.material !== line; });
  const wl = (a, c, e, f) => { G.colliders.push({ x1: a - .25, x2: c + .25, z1: e - .25, z2: f + .25, y0: -1, y1: 5 }); G.city.bld.push({ x1: a, x2: c, z1: e, z2: f, h: TOP }); }; wl(x0 - w, x0, z0 - w, z1 + w); wl(x1, x1 + w, z0 - w, z1 + w); wl(x0, x1, z0 - w, z0); wl(x0, X - d, z1, z1 + w); wl(X + d, x1, z1, z1 + w); G.city.bld.push({ x1: x0, x2: x1, z1: z0, z2: z1, y0: GAR.h - .15, h: TOP }, { x1: X - d, x2: X + d, z1: z1, z2: z1 + w, y0: dh - .1, h: TOP });
  { const l = vLight(0xffdca8, 2.4, 13); l.position.set(X, 3, z1 + 2.2); l.nightOnly = true; }
  // hidden stand-ins, so every shader the cars need is made while the loading screen is up
  { const px = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); px.colorSpace = T.SRGBColorSpace; px.needsUpdate = true; const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); tri.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); tri.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2)); tri.setAttribute('color', new T.Float32BufferAttribute(new Array(12).fill(1), 4)); const h = new T.Group(); h.position.set(X, 1, 0); h.scale.setScalar(.001); h.visible = false;
    for (const m of [...Object.values(kinds(px)), paintMat(0xffffff, { fade: { uGB: { value: new T.Color() }, uFade: { value: 0 } } }), pane(0, .5), std(0, { metalness: .2, ...D2 }), plates()]) { m.envMap = gfx.cubeTex; const o = new T.Mesh(tri, m); o.receiveShadow = true; h.add(o); } h.add(new T.Sprite(flare(0xffffff)), new T.Mesh(new T.PlaneGeometry(1, 1), blobM)); scene.add(h); }

  /* ---- where every car stands ---- */
  let cur = by.porsche, loading = null, onLoad = () => {}; const ready = e => !!e.c;
  const look = e => (e.id === 'porsche' ? save.car : save.cars[e.id] ??= { col: e.c.factory, ...DEFP });
  const paintIt = e => { const o = look(e); e.c.setPaint(o.col, o.fin, o.fade); e.c.setTint(o.tint); if (e.id === 'porsche') { e.c.setRims(o.rim, o.rimCol); e.c.setRoof(o.open); } };
  const box = e => { G.freeCol(e.col); const c = Math.abs(Math.cos(e.h)), s = Math.abs(Math.sin(e.h)), hw = (e.c?.wide || 1.9) / 2 + .34, hl = (e.c?.len || 4.4) / 2 + .3, a = hw * c + hl * s, q = hl * c + hw * s; Object.assign(e.col, { x1: e.x - a, x2: e.x + a, z1: e.z - q, z2: e.z + q }); world.add(e.col, .3, .05, e.y - 1, e.y + 1.4); };
  const flat = (e, x, z, h) => { Object.assign(e, { x, z, h, y: G.edgeY(x, z) }); const c = e.c; if (!c) return; c.g.position.set(x, 0, z); c.g.rotation.y = h; c.body.position.y = e.y; c.body.rotation.set(0, 0, 0); for (const w of c.wh) { w.piv.position.y = w.y0 + e.y; w.piv.rotation.y = 0; } if (c.blob) c.blob.position.y = e.y + .012; c.lights(false, false, false, false); c.g.updateMatrixWorld(true); };
  const covers = prop('covered_car'); // what stands in a bay while its car is still on the way
  function setC(e) { paintIt(e); flat(e, e.x, e.z, e.h); e.cover && (e.cover.visible = false); box(e); }
  for (const e of list) { const [x, z, h] = e.home; e.h = h; if (e.c) continue; e.cover = new T.Group(); for (const p of covers) { const m = new T.Mesh(p.geo, p.mat); m.castShadow = false; m.receiveShadow = true; e.cover.add(m); } e.cover.position.set(x, GAR.y, z); e.cover.rotation.y = h; group.add(e.cover); e.x = x; e.z = z; e.y = GAR.y; box(e); }
  async function load(e) { if (e.c || e.state === 'gone') return e.c; return e.job ??= (async () => { const f = await fetchModel('car_' + e.id); if (!f) { e.state = 'gone'; e.job = null; return null; } await new Promise(r => setTimeout(r, 0)); e.c = makeCar(e.id, f); setC(e); onLoad(e); return e.c; })(); }
  const loadAll = () => (loading ??= (async () => { for (const e of [...list].sort((a, q) => Math.hypot(a.x - G.P.x, a.z - G.P.z) - Math.hypot(q.x - G.P.x, q.z - G.P.z))) { await load(e); await new Promise(r => setTimeout(r, QUAL.low ? 260 : 60)); } if (list.some(e => e.state === 'gone')) setTimeout(() => { for (const e of list) if (e.state === 'gone') e.state = ''; loading = null; }, 60000); })());
  // which car the steering wheel belongs to; the one she leaves stays where it is
  function use(e, x = e.x, z = e.z, h = e.h) { if (!e.c) return false; if (e !== cur) { const o = cur; o.x = G.pcar.x; o.z = G.pcar.z; o.h = G.pcar.h; o.y = G.phys.y; o.c.lights(false, false, false, false); cur = e; G.freeCol(e.col); G.setCar(e.c, x, z, h); box(o); } else G.setCar(e.c, x, z, h); save.lastCar = e.id; keep(); return true; }
  const taken = (x, z, but) => list.some(e => e !== but && Math.hypot((e === cur ? G.pcar.x : e.x) - x, (e === cur ? G.pcar.z : e.z) - z) < 5.2);
  const send = e => { if (e === cur) { if (G.driving) return; const [x, z, h] = e.home; G.setCar(e.c, x, z, h); } else { flat(e, ...e.home); box(e); } };
  // she can ask for any car: it is brought to the nearest place where cars wait, normally the front door
  async function bring(id) { const e = by[id]; if (G.driving) return say('step out of this one first'); if (G.away) return say('the cars are waiting on dry land'); if (!ready(e)) { say('one moment, the ' + e.name + ' is on its way'); if (!await load(e)) return say('the ' + e.name + ' is not here yet. try again a little later'); if (G.driving || G.away) return; } const P = G.P; let spot = [6.5, 20, 0]; if (!G.up && P.z > 24) { let bd = 1e9; for (const p of G.town.PLACES) { const c = p[6]; if (!c || p[0] === 'Garage') continue; const d = Math.hypot(c[0] - P.x, c[1] - P.z); if (d < bd) { bd = d; spot = c; } } }
    for (const o of list) if (o !== e && Math.hypot((o === cur ? G.pcar.x : o.x) - spot[0], (o === cur ? G.pcar.z : o.z) - spot[1]) < 5.2) send(o); use(e, ...spot); say(`the ${e.name} is waiting ${spot[1] === 20 ? 'at the front door' : 'just down the street'}`); return true; }

  for (const e of list) items.push({ get x() { return e.x; }, get z() { return e.z; }, r: 3.7, get off() { return e === cur || !e.c || G.driving; }, label: () => 'car|get in the ' + e.name, fn() { if (use(e)) G.enterCar(); }, label2: () => 'spray-can|choose its colour', fn2() { use(e); G.hooks.garage(); } });
  items.push({ x: X + 6.4, z: 15.6, r: 2.2, bias: .5, label: () => 'car|see all the cars', fn: () => G.hooks.garage('cars') });
  const where = e => { if (!e.c) return e.state === 'gone' ? 'Not here yet' : 'On its way'; const x = e === cur ? G.pcar.x : e.x, z = e === cur ? G.pcar.z : e.z; return inGar(x, z) ? 'In the garage' : Math.hypot(x - 6.5, z - 20) < 6 ? 'At the front door' : 'Out in town'; };
  const S = { list, by, load, loadAll, use, bring, look, paintIt, where, home() { if (G.driving) return say('step out first, then they can all go home'); for (const e of list) if (e.c) send(e); say('every car is back in the garage'); }, get cur() { return cur; }, set onLoad(f) { onLoad = f; },
    tiles: () => list.map(e => tile('car', e.name, where(e), 'bring', e.id, { on: e === cur })).join('') };
  /* ---- light and what is drawn ---- */
  const cam = G.camera, L = U.uGarL.value, D = U.uGarD.value, tc = new T.Color(1, .93, .84); let t0 = 0;
  // the empty garage as seen from its middle, taken once: the paint, the glass and the floor mirror it. The lamps are left out, the shader draws those exactly
  let shot = null, on = 0; const photo = () => {
    shot = new T.WebGLCubeRenderTarget(QUAL.low ? 128 : 256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); const cc = new T.CubeCamera(.1, 60, shot); cc.position.set(X, 1.5, 1); cc.coordinateSystem = renderer.coordinateSystem; cc.updateCoordinateSystem(); cc.updateMatrixWorld(true);
    const hid = scene.children.filter(o => o.visible && !o.isLight && o !== group), cov = list.map(e => e.cover).filter(c => c?.visible), sun = []; scene.traverse(o => { if (o.isLight) { sun.push([o, o.intensity]); o.intensity = 0; } }); [...hid, ...cov].forEach(o => { o.visible = false; });
    const was = [L.clone(), D.clone(), rm.emissiveIntensity, tube.emissiveIntensity, U.uRoom.value, U.uGarOn.value]; L.set(1, 1, 1); D.set(0, 0, 0); rm.emissiveIntensity = .2; tube.emissiveIntensity = 0; U.uRoom.value = null; U.uGarOn.value = 0;
    cc.children.forEach((c, i) => { shot.texture.generateMipmaps = i === 5; renderer.setRenderTarget(shot, i); renderer.clear(); renderer.render(scene, c); }); renderer.setRenderTarget(null);
    L.copy(was[0]); D.copy(was[1]); [rm.emissiveIntensity, tube.emissiveIntensity, U.uRoom.value, U.uGarOn.value] = was.slice(2); for (const [o, i] of sun) o.intensity = i; [...hid, ...cov].forEach(o => { o.visible = true; }); };
  const mirror = (inside, dt) => { if (inside && !shot && gfx.t > .5) photo(); on = !shot || U.uRoomOn.value ? 0 : Math.min(1, Math.max(0, on + (inside ? dt : -dt) * 2.5)); if (on) U.uRoom.value = shot.texture; U.uGarOn.value = on; };
  G.anim.push((t, dt) => { const n = sky.night, k = 4.1 / Math.max(.3, gfx.expo || .8); L.set(tc.r, tc.g, tc.b).multiplyScalar(k); D.set(.9, 1, 1.12).multiplyScalar((1 - n) * 5 * (1 - .45 * sky.over)); rm.emissiveIntensity = k * .2; tube.emissiveIntensity = k * 2; warm.emissiveIntensity = .3 + 2.4 * n;
    const px = cam.position.x, pz = cam.position.z, dg = Math.hypot(px - X, Math.max(0, Math.abs(pz - 1) - 16)), show = !G.away && !G.hidTown && dg < 230, inside = inGar(px, pz, -.2) && cam.position.y < 4.6, peek = inside || dg < 85 && pz > z1; group.visible = show; mirror(show && inside, dt); if (!loading && !G.up && dg < 120 && (t0 += dt) > .4) loadAll(); else if (!loading && t > 25 && !QUAL.low) loadAll();
    for (const e of list) { if (!e.c) continue; const act = e === cur, x = act ? G.pcar.x : e.x, z = act ? G.pcar.z : e.z, gin = inGar(x, z), d = Math.hypot(x - px, z - pz); const v = !G.away && !G.hidTown && (gin ? show && peek : act || d < 150); e.c.g.visible = v; if (!v) continue; if (e.c.blob) { e.c.blob.visible = gin; if (act) e.c.blob.position.y = G.phys.y + .012; } if (e.gin !== gin) { e.gin = gin; e.c.g.traverse(o => { if (o.isMesh && o !== e.c.blob) { o.userData.cs ??= o.castShadow; o.castShadow = o.userData.cs && !gin; } }); } } });
  G.hooks.mini2 = (g, px, pz) => { g.fillStyle = '#b9b4a9'; g.fillRect(px(x0 - w), pz(z0 - w), (x1 - x0 + 2 * w) * .8, (z1 - z0 + 2 * w) * .8); };
  { const c = by.porsche.c, q = new T.Mesh(new T.PlaneGeometry(2.2, 4.8).rotateX(-PI / 2), blobM); q.renderOrder = 1; q.visible = false; c.g.add(q); c.blob = q; }
  { const p = by.porsche, [x, z, h] = p.home; G.setCar(p.c, x, z, h); }
  return S;
}
