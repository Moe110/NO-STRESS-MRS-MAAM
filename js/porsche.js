// Her car: a Porsche 911 Carrera 4S, from the model by Karol Miklas (see CREDITS.md), simplified for real-time use. The cabin, the lights that work,
// the roof that slides back over the rear window and the Egyptian number plates are made here.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { register, paintMat } from './materials.js';
import { scene, addMover, gfx } from './gfx.js';
import { A, bake } from './assets.js';
import { wheelGeo } from './cars.js';

const PI = Math.PI, V = (x, y, z) => new T.Vector3(x, y, z), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// wheel radius, axles and half the track; vehicle.js drives on the same numbers
const R = .327, AXLE = 1.22, TRACK = .75;

/* Egyptian plate: blue band, Eastern Arabic digits on the left, letters on the right */
export function plateTex(digits = '٧٣٩', letters = 'رسد') { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#f4f5f3'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#2f8fd0'; g.fillRect(0, 0, 512, 66); g.fillStyle = '#10151b'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = '700 44px "Segoe UI",Arial,sans-serif'; g.fillText('EGYPT', 130, 35); g.font = '700 48px "Segoe UI",Tahoma,Arial,sans-serif'; g.fillText('مصر', 384, 30);
  g.fillRect(253, 66, 6, 190); g.lineWidth = 12; g.strokeStyle = '#10151b'; g.strokeRect(6, 6, 500, 244); g.font = '700 112px "Segoe UI",Tahoma,Arial,sans-serif'; [...digits].forEach((d, i) => g.fillText(d, 56 + i * 73, 166)); [...letters].forEach((l, i) => g.fillText(l, 462 - i * 76, 148)); // each sign is drawn on its own: digits left to right, letters right to left
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

/* the cabin: dark leather with yellow centres, a dashboard, a console and two small seats in the back */
function cabinGeo() {
  const l = [], box = (x, y, z, w, h, d, c, r = .02, rx = 0, ry = 0, rz = 0) => { const n = 4, g = new T.BoxGeometry(w, h, d, n, n, n), p = g.attributes.position, q = V(); r = Math.min(r, w / 2, h / 2, d / 2); for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const e = V(clamp(q.x, r - w / 2, w / 2 - r), clamp(q.y, r - h / 2, h / 2 - r), clamp(q.z, r - d / 2, d / 2 - r)), v = q.clone().sub(e); if (v.lengthSq() > 1e-9) q.copy(e).addScaledVector(v.normalize(), r); p.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals(); g.applyMatrix4(new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(1, 1, 1))); const k = new T.Color(c), a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) k.toArray(a, i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); l.push(g); };
  const Y = 0xe8b411, K = 0x19191c, D = 0x0d0d0f;
  box(0, .27, -.2, 1.5, .04, 2.3, D); box(0, .4, -.05, .22, .26, 1.3, K, .04); box(0, .545, -.05, .15, .02, .7, D, .01); box(0, .6, .27, .22, .2, .22, K, .04, -.5); box(0, .585, .03, .035, .1, .035, 0x9a9da2, .015, -.15);
  for (const s of [1, -1]) {
    const x = s * .36; box(x, .43, -.12, .3, .13, .5, Y, .05); box(x, .74, -.42, .29, .56, .1, Y, .045, -.2); box(x, 1.02, -.5, .2, .15, .09, K, .04, -.15);
    for (const q of [-1, 1]) { box(x + q * .19, .455, -.12, .1, .17, .5, K, .045); box(x + q * .175, .72, -.4, .1, .5, .15, K, .045, -.2); } box(x, .745, -.45, .4, .58, .1, K, .045, -.2);
    box(s * .33, .5, -.86, .42, .1, .34, K, .04); box(s * .33, .69, -1.07, .42, .36, .09, K, .04, -.35); // the back seats
    box(s * .73, .6, .02, .05, .46, 1.15, K, .02); box(s * .7, .62, -.02, .035, .12, .8, Y, .015); box(s * .69, .56, -.05, .07, .05, .42, K, .02); box(s * .72, .825, -.05, .05, .035, 1.0, D, .015);
  }
  box(0, .8, -1.36, 1.1, .03, .55, D, .01); box(0, .55, -1.15, 1.2, .5, .04, D); // shelf below the rear window
  box(0, .79, .62, 1.42, .13, .42, K, .05); box(0, .665, .5, 1.36, .1, .2, 0x2a2a2e, .04); box(-.33, .735, .44, .62, .035, .1, Y, .015); box(.36, .865, .49, .36, .07, .18, K, .035, .12); box(0, .7, .4, .27, .17, .06, D, .02, -.2);
  for (const x of [.27, .36, .45]) box(x, .835, .405, .075, .05, .01, 0x050506, .004); for (const x of [-.55, -.3, .56]) box(x, .765, .405, .12, .04, .01, 0x050506, .004);
  return mergeGeometries(l);
}

export function heroCar(color) {
  const src = A.porsche_911.scene; src.updateMatrixWorld(true); const geo = {}; src.traverse(o => { if (o.isMesh) geo[o.name] = bake(o, o.matrixWorld); }); const map = src.getObjectByName('tail').material.map, crest = src.getObjectByName('crest').material.map; for (const t of [map, crest]) t.anisotropy = 8;
  // the triangles of a part whose middle passes the test
  const only = (g, f) => { const p = g.attributes.position, ix = g.index.array, out = []; for (let i = 0; i < ix.length; i += 3) { const m = k => (p.getComponent(ix[i], k) + p.getComponent(ix[i + 1], k) + p.getComponent(ix[i + 2], k)) / 3; if (f(m(0), m(1), m(2))) out.push(ix[i], ix[i + 1], ix[i + 2]); } const o = new T.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(out); return o; };
  const g = new T.Group(), body = new T.Group(), roofG = new T.Group(), RC = [0, 1.2, -.38]; g.add(body); body.add(roofG); roofG.position.set(...RC); geo.roof.translate(-RC[0], -RC[1], -RC[2]);
  const D = { side: T.DoubleSide }, std = (c, o) => register(new T.MeshStandardMaterial({ color: c, roughness: .5, ...o })), glow = (c, e, k) => std(c, { emissive: e, emissiveIntensity: k, roughness: .15 });
  const fade = { uGB: { value: new T.Color(0x070709) }, uFade: { value: 0 } }, paint = paintMat(color, { fade });
  const pane = (c, o) => register(new T.MeshPhysicalMaterial({ color: c, roughness: .03, transparent: true, opacity: o, clearcoat: 1, depthWrite: false, ...D }), { drops: 1 });
  const cabin = std(0xffffff, { vertexColors: true, roughness: .55, emissive: 0x332a18, emissiveIntensity: .1 }), spoke = std(0x141416, { metalness: .75, roughness: .3, ...D }), alloy = std(0x141416, { vertexColors: true, metalness: .75, roughness: .3, ...D });
  const silver = std(0xc6c9cd, { metalness: 1, roughness: .2, ...D }), glass = pane(0x07090c, .62);
  const MT = { paint, roof: paint, bits: paint, trim: std(0x101012, { roughness: .45, metalness: .2, ...D }), black: std(0x060607, { roughness: .8, ...D }), silver, window: glass, screen: pane(0x10181c, .16), cover: pane(0xaeb9c4, .12), head: glow(0xdfe6ee, 0xfff6e6, 1), drl: glow(0xdfe6ee, 0xf2f6ff, 3), tail: std(0xffffff, { map, emissiveMap: map, emissive: 0xff6a5a, emissiveIntensity: .3, roughness: .15, ...D }), badge: std(0x34363a, { map, transparent: true, depthWrite: false, metalness: .3, roughness: .3 }), crest: std(0xffffff, { map: crest, transparent: true, depthWrite: false, metalness: .5, roughness: .35 }) };
  const sigL = glow(0xc9c4ba, 0xff8a10, 0), sigR = glow(0xc9c4ba, 0xff8a10, 0), tyre = std(0x0c0c0d, { roughness: .85 }), steel = std(0x85888c, { metalness: .9, roughness: .4, ...D }), cal = std(0xf0b010, { roughness: .35 }), dark = std(0x141416, { roughness: .9, side: T.BackSide }), mats = [...new Set(Object.values(MT)), sigL, sigR, cabin, spoke, alloy, tyre, steel, cal, dark];
  const clear = /window|screen|cover|badge|crest/, add = (k, m, to = body, q = geo[k]) => { const o = new T.Mesh(q, m); o.castShadow = !clear.test(k); o.receiveShadow = true; to.add(o); return o; };
  for (const k in MT) add(k, MT[k], k === 'roof' ? roofG : body); add('sigL', sigL); add('sigR', sigR); add('cabin', cabin, body, cabinGeo());
  // from inside, the bodywork is dark lining instead of paint
  add('screen', dark, body, only(geo.paint, (x, y, z) => y > .3 && z > -1.72 && z < .95)); add('screen', dark, roofG, geo.roof);
  /* the indicators in the rear lamps light the clear strip in the middle of each lens */
  { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(map.image, 0, 0, 512, 512); const d = x.getImageData(0, 0, 512, 512), p = d.data; for (let i = 0; i < p.length; i += 4) { const y = i / 4 / 512 | 0, w = y < 390 ? 0 : clamp((Math.min(p[i + 1], p[i + 2]) - 50) * 2.6, 0, 255); p[i] = p[i + 1] = p[i + 2] = w; p[i + 3] = 255; } x.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.flipY = false; t.colorSpace = T.SRGBColorSpace;
    for (const s of [1, -1]) { const m = std(0, { emissive: 0xff7a08, emissiveMap: t, emissiveIntensity: 0, transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 1 }); mats.push(m); (s > 0 ? sigL : sigR).userData.rear = m; add('screen', m, body, only(geo.tail, (x, y) => x * s > .4 && y > .6)); } }
  { const pm = std(0xffffff, { map: plateTex(), roughness: .4 }); mats.push(pm); for (const [y, z, rx, ry] of [[.385, 2.2, 0, 0], [.458, -2.16, .1, PI]]) { const h = new T.Group(), f = new T.Mesh(new T.BoxGeometry(.38, .198, .012), MT.trim), p = new T.Mesh(new T.PlaneGeometry(.362, .181), pm); h.position.set(0, y, z); h.rotation.set(rx, ry, 0, 'YXZ'); p.position.z = .0075; p.receiveShadow = true; h.add(f, p); body.add(h); } }
  // four times the same wheel; the ones on the right are turned round, and the brake calipers stay still while the wheel spins
  const calR = geo.caliper.clone().scale(-1, 1, 1); { const a = calR.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } }
  const alt = {}, wh = [[1, AXLE], [-1, AXLE], [1, -AXLE], [-1, -AXLE]].map(([s, z], i) => { const piv = new T.Group(), sp = new T.Group(), flip = new T.Group(); piv.position.set(s * TRACK, R, z); flip.rotation.y = s > 0 ? 0 : PI; add('tyre', tyre, flip); const own = [add('rim', spoke, flip), add('lip', silver, flip)], other = add('rim', alloy, flip, new T.BufferGeometry()); other.visible = false; add('disc', steel, flip); sp.add(flip); piv.add(sp); add('caliper', cal, piv, s > 0 ? geo.caliper : calR); g.add(piv); return { piv, sp, front: i < 2, y0: R, x0: TRACK, z0: z, side: s, own, other }; });
  let sw; { const f = new T.Group(); f.position.set(.36, .8, .33); f.rotation.x = -1.2; sw = new T.Group(); const a = [new T.TorusGeometry(.165, .015, 10, 40).rotateX(PI / 2), new T.CylinderGeometry(.05, .055, .03, 20)]; for (const r of [0, PI, PI / 2]) a.push(new T.BoxGeometry(.13, .012, .03).translate(.095, 0, 0).rotateY(-r)); const m = new T.Mesh(mergeGeometries(a.map(q => { q.deleteAttribute('uv'); return q.toNonIndexed(); })), MT.trim); m.castShadow = true; sw.add(m); const mk = new T.Mesh(new T.BoxGeometry(.026, .032, .032).translate(0, 0, .165), cal); sw.add(mk); f.add(sw); body.add(f); }
  { const m = std(0x17324a, { emissive: 0x6fa8ff, emissiveIntensity: .3, roughness: .2 }); mats.push(m); const s = new T.Mesh(new T.PlaneGeometry(.19, .1), m); s.position.set(0, .725, .372); s.rotation.set(-.2, PI, 0); body.add(s); }
  scene.add(g); addMover(g); let cur, open = 0, goal = 0;
  const c = { id: 'porsche', name: 'Porsche', len: 4.36, wide: 1.88, spec: {}, tail: 2.2, pipe: .47, g, body, wh, sw, paint, mats, seat: { x: .36, y: 1.06, z: -.14 }, get open() { return open; },
    setEnv(t) { if (t === cur) return; cur = t; mats.forEach(m => { m.envMap = t; m.envMapIntensity = 1; m.needsUpdate = true; }); },
    setPaint(col, fin = 0, fd = false) { paint.color.set(col); paint.metalness = [.5, .7, .05, .1][fin]; paint.roughness = [.36, .24, .3, .62][fin]; paint.clearcoat = fin === 3 ? 0 : 1; fade.uFade.value = fd ? 1 : 0; },
    setRims(style, col) { spoke.color.set(col); alloy.color.set(col); for (const w of wh) { w.own.forEach(m => { m.visible = !style; }); w.other.visible = !!style; if (style) w.other.geometry = alt[style] ??= wheelGeo(style, false, .37).translate(.032, 0, 0); } },
    glow(v) { cabin.emissiveIntensity = v; }, setTint(v) { glass.opacity = .3 + v * .7; }, setRoof(o) { goal = o ? 1 : 0; },
    lights(head, brake, left, right) { MT.drl.emissiveIntensity = head ? 7 : 2.2; MT.head.emissiveIntensity = head ? 9 : .3; MT.tail.emissiveIntensity = brake ? 7 : head ? 2 : .25; for (const [m, on] of [[sigL, left], [sigR, right]]) { m.emissiveIntensity = on ? 7 : 0; m.userData.rear.emissiveIntensity = on ? 7 : 0; } },
    update(dt) { if (Math.abs(goal - open) < 1e-3) open = goal; else open += Math.sign(goal - open) * Math.min(dt / 1.8, Math.abs(goal - open)); const r = open * open * (3 - 2 * open); roofG.position.set(RC[0], RC[1] + .07 * Math.sin(Math.min(1, open * 1.6) * PI / 2) - .1 * r, RC[2] - .84 * r); roofG.rotation.x = -.29 * r; } };
  gfx.hero = c; return c;
}
