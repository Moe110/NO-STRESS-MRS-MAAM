// The hero: one realistic character with a full facial rig, layered animation and procedural life.
// clips (idle / walk / run / sit) -> blend tree -> pose layers (swim, dance, hold) -> breathing -> foot IK -> look-at -> eyes + face
import * as T from 'three';
import { A } from './assets.js';
import { register, scanTex, U } from './materials.js';
import { addMover } from './gfx.js';
import { rotW, ik2, Spring, Spring1, clamp, damp, wrap } from './rig.js';

const R = Math.random, X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0);
const v0 = new T.Vector3(), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), side = new T.Vector3(), fwd = new T.Vector3(), q0 = new T.Quaternion();
const EXPR = {
  smile: { MouthSmileLeft: .62, MouthSmileRight: .62, CheekSquintLeft: .45, CheekSquintRight: .45, MouthDimpleLeft: .2, MouthDimpleRight: .2 },
  joy: { MouthSmileLeft: .85, MouthSmileRight: .85, CheekSquintLeft: .7, CheekSquintRight: .7, JawOpen: .16, BrowInnerUp: .3, MouthUpperUpLeft: .2, MouthUpperUpRight: .2 },
  surprise: { BrowInnerUp: .9, BrowOuterUpLeft: .8, BrowOuterUpRight: .8, EyeWideLeft: .7, EyeWideRight: .7, JawOpen: .25 },
  focus: { BrowDownLeft: .55, BrowDownRight: .55, EyeSquintLeft: .3, EyeSquintRight: .3, MouthPressLeft: .3, MouthPressRight: .3 },
  sleepy: { EyeBlinkLeft: .55, EyeBlinkRight: .55, BrowInnerUp: .2, MouthClose: .05 },
  yum: { MouthPucker: .35, MouthSmileLeft: .35, MouthSmileRight: .35, CheekPuff: .25, EyeSquintLeft: .3, EyeSquintRight: .3 },
  rest: { MouthSmileLeft: .1, MouthSmileRight: .1 },
};
const VIS = ['v_aa', 'v_E', 'v_I', 'v_O', 'v_U', 'v_PP', 'v_FF', 'v_SS', 'v_DD', 'v_nn', 'v_RR'];
export const LOOKS = [
  { n: 'a grey tee and blue jeans', top: 0, bot: 0 }, { n: 'a lilac top and dark jeans', top: 0x9b86d8, bot: 0x20242f }, { n: 'a cream top and blue jeans', top: 0xe9dcc6, bot: 0 }, { n: 'an emerald top and black jeans', top: 0x1d7a57, bot: 0x17171a },
  { n: 'a rose top and light jeans', top: 0xd8708f, bot: 0x7f9bb8 }, { n: 'an all black look', top: 0x1b1b20, bot: 0x141416 }, { n: 'a red top and white jeans', top: 0xb3202c, bot: 0xd9d6cf },
];
// photo poses: hand targets in the character's own space (+x is her left, +z in front), f = right foot, s = elbow swivel, el = where the elbow points, hL/hR = finger direction then index-finger side (x mirrored for the right)
export const POSES = {
  stand: { n: 'Relaxed' }, wave: { n: 'Wave', R: [-.4, 1.62, .14], s: .5, lean: -.03, wave: 1, e: 'joy' }, hips: { n: 'Hands on hips', L: [.235, 1.07, .0], R: [-.235, 1.07, .0], el: [1, -.15, -.45], hL: [-.45, -.5, .7, 0, .8, .55], hR: [-.45, -.5, .7, 0, .8, .55], lean: .05 }, cheer: { n: 'Hooray', L: [.33, 1.82, .1], R: [-.33, 1.82, .1], s: .2, e: 'joy', bounce: 1 },
  think: { n: 'Thinking', R: [-.07, 1.35, .19], L: [-.01, 1.11, .2], el: [.45, -1, .1], hR: [-.25, .85, -.45, 1, 0, 0], hL: [-1, 0, .05, 0, .3, 1], lean: .05, tilt: .12, e: 'focus' }, crossed: { n: 'Arms crossed', L: [-.06, 1.2, .2], R: [.05, 1.15, .245], el: [.9, -.7, .1], hL: [-.9, .15, -.4, 0, 1, 0], hR: [-.9, .15, -.4, 0, 1, 0], lean: .03 }, selfie: { n: 'Selfie', R: [-.3, 1.58, .5], s: .4, lean: -.05, tilt: -.12, e: 'joy' },
  star: { n: 'Star jump', L: [.62, 1.62, .02], R: [-.62, 1.62, .02], s: 0, wide: .3, e: 'joy' }, stretch: { n: 'Big stretch', L: [.06, 1.93, .02], R: [-.06, 1.93, .02], s: .9, lean: .1, e: 'sleepy' }, tree: { n: 'Yoga tree', L: [.03, 1.86, .06], R: [-.03, 1.86, .06], s: 1.1, f: [.02, .62, .1], e: 'rest' },
  disco: { n: 'Disco', R: [-.5, 1.78, .16], L: [.19, 1.0, .06], s: .9, lean: -.09, e: 'joy' }, shy: { n: 'Shy', L: [.05, .92, .2], R: [-.03, .92, .21], s: .3, tilt: .16, lean: .03, e: 'smile' },
  five: { R: [-.12, .72, .42], s: .2, lean: 0 }, throw: { R: [-.28, 1.72, .34], s: .4 }, sip: { R: [-.08, 1.43, .2], el: [.6, -.8, 0], hR: [-.8, .3, -.3, 0, 1, 0] }, // used by the game itself
};
export const HAIRS = ['long and loose', 'a low ponytail', 'a low bun', 'a side braid', 'a sleek bob'];

const NONE = {};
export function hero(groundY) {
  const g = new T.Group(), body = new T.Group(), root = A.hero.scene; body.add(root); g.add(body);
  const uA = { value: new T.Vector3() }, uB = { value: new T.Vector3() }, u = { uSwayA: uA, uSwayB: uB, uTie: { value: new T.Vector4() }, uWetMe: { value: 0 }, uWr: { value: new T.Vector3() }, tWr: { value: scanTex('wrinkle') }, uTop: { value: new T.Color() }, uBot: { value: new T.Color() }, uTint: { value: new T.Vector2() }, uPat: { value: new T.Vector4(0, 1, 1, 1) }, uShoe: { value: new T.Vector4() } };
  const meshes = {}; root.traverse(o => { if (!o.isMesh) return; const k = o.material.name === 'opacity' ? 'hair' : o.material.name, src = o.material; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; meshes[k] = o;
    const m = k === 'head' ? new T.MeshPhysicalMaterial({ clearcoat: 1 }) : new T.MeshStandardMaterial(); m.map = src.map; m.normalMap = src.normalMap; m.roughnessMap = src.roughnessMap; m.roughness = k === 'hair' ? .5 : 1; m.name = k; if (k === 'hair') { m.alphaTest = .38; m.side = T.DoubleSide; m.alphaToCoverage = true; m.envMapIntensity = .4; }
    for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 8; o.material = register(m, { human: { kind: k, u, sway: k !== 'body' } }); });
  const B = {}; root.traverse(o => { if (o.isBone || /^Bip01/.test(o.name)) B[o.name.replace(/^Bip01_?/, '') || 'root'] = o; });
  const faces = [meshes.head, meshes.hair].filter(m => m.morphTargetInfluences), dict = meshes.head.morphTargetDictionary, W = {}, goal = {}; for (const n in dict) W[n] = goal[n] = 0;

  /* ---- clips + blend tree ---- */
  const mx = new T.AnimationMixer(root), clip = n => { const c = A[n].animations[0].clone(); c.tracks = c.tracks.filter(t => !/^RootNode|Footsteps|MotionExtraction/.test(t.name) && !/scale$/.test(t.name)); return c; };
  const act = {}; for (const [k, f] of [['idle', 'f_idle'], ['walk', 'f_walk_neutral'], ['run', 'f_run_neutral'], ['sit', 'f_sit_chair_idle_neutral_01']]) { const a = act[k] = mx.clipAction(clip(f)); a.play(); a.weight = k === 'idle' ? 1 : 0; }
  // drop any forward travel baked in the clips so the body stays above the root
  for (const k of ['walk', 'run']) for (const t of act[k].getClip().tracks) if (/^Bip01\.position/.test(t.name)) { const n = t.values.length / 3, dx = t.values[(n - 1) * 3] - t.values[0], dz = t.values[(n - 1) * 3 + 2] - t.values[2]; for (let i = 0; i < n; i++) { t.values[i * 3] -= dx * i / (n - 1); t.values[i * 3 + 2] -= dz * i / (n - 1); } }
  // root motion: the planted foot tells how fast the body travels at every moment of the stride
  const feet = [B.L_Foot, B.R_Foot], gait = {}; root.updateMatrixWorld(true);
  for (const k of ['walk', 'run']) { for (const j in act) act[j].weight = j === k ? 1 : 0; const N = 40, D = act[k].getClip().duration, z = [], y = [];
    for (let i = 0; i <= N; i++) { act[k].time = D * i / N * .9999; mx.update(0); g.updateMatrixWorld(true); z.push(feet.map(f => v0.setFromMatrixPosition(f.matrixWorld).z)); y.push(feet.map(f => v0.setFromMatrixPosition(f.matrixWorld).y)); }
    const c = []; for (let i = 0; i < N; i++) { const s = y[i][0] + y[i + 1][0] < y[i][1] + y[i + 1][1] ? 0 : 1; c.push(Math.max(0, -(z[i + 1][s] - z[i][s]) / (D / N))); }
    const sorted = [...c].sort((a, b) => a - b), med = sorted[N * .6 | 0], avg = Math.max(med, .3); gait[k] = { D, v: avg, curve: c.map(q => clamp(q / avg, .75, 1.2)) }; }
  act.idle.weight = 1; act.walk.weight = act.run.weight = 0; mx.update(0); g.updateMatrixWorld(true);
  const headF = v0.set(0, 0, 1).applyQuaternion(q0.setFromRotationMatrix(new T.Matrix4().extractRotation(B.Head.matrixWorld)).invert()).clone(); // which local axis of the head looks forward

  /* ---- extra hair styles made of strand cards ---- */
  const strands = (n, len, fn) => { const p = [], uv = [], sw = [], ix = [], nr = []; const S = 18; for (let i = 0; i < n; i++) { const o = fn(i, n), b = p.length / 3, [u0, u1] = [[.052, .112], [.135, .178], [.23, .27]][i % 3]; for (let s = 0; s <= S; s++) { const t = s / S, c = o.at(t), w = o.w * (1 - t * t * .75); for (const k of [-1, 1]) { p.push(c.x + o.s.x * w * k, c.y + o.s.y * w * k, c.z + o.s.z * w * k); nr.push(o.n.x, o.n.y, o.n.z); uv.push(k < 0 ? u0 : u1, .2 + t * .48); sw.push(1.002 + o.sway * t); } if (s < S) { const q = b + s * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } }
    const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.Float32BufferAttribute(p, 3)); ge.setAttribute('normal', new T.Float32BufferAttribute(nr, 3)); ge.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); ge.setAttribute('_sway', new T.Float32BufferAttribute(sw, 1)); ge.setIndex(ix);
    const m = new T.Mesh(ge, meshes.hair.material); m.castShadow = true; m.frustumCulled = false; m.visible = false; return m; };
  const hv = (x, y, z) => new T.Vector3(x, y, z), HP = v1.setFromMatrixPosition(B.Head.matrixWorld).clone(), inv = new T.Matrix4().copy(B.Head.matrixWorld).invert(); // authored in standing world space, then parented to the head bone
  const ring = (n, c, r, tail) => strands(n, 1, i => { const a = i * 2.399, k = .35 + .65 * Math.sqrt((i + .5) / n), dx = Math.cos(a) * r * k, dy = Math.sin(a) * r * k; return tail(a, dx, dy, c); });
  const NY = HP.y - .035, NZ = HP.z - .088, back = a => hv(Math.cos(a) * .55, .12, -.8 + Math.sin(a) * .2).normalize();
  const style = [[], [ring(64, hv(0, NY, NZ), .02, (a, dx, dy, c) => ({ w: .012, sway: 1.1, n: back(a), s: hv(1, 0, .2 * Math.sin(a)).normalize(), at: t => hv(c.x + dx * (1 + Math.sin(t * 3.14) * 1.2), c.y + dy * (1 - t) - t * .36, c.z + dy * .5 - .045 * Math.sin(Math.min(1, t * 2.2) * 1.57) + t * .015) }))],
    [ring(90, hv(0, NY + .012, NZ - .03), .03, (a, dx, dy, c) => { const tl = a, rr = .036 + .008 * Math.sin(a * 3), ph = a * 5; return { w: .008, sway: .05, n: hv(Math.cos(a) * .6, Math.sin(a) * .6, -.7).normalize(), s: hv(-Math.sin(tl), Math.cos(tl), .2).normalize(), at: t => { const q = ph + t * 3.4, x = Math.cos(q) * rr, z = Math.sin(q) * rr; return hv(c.x + x * Math.cos(tl) , c.y + x * Math.sin(tl), c.z + z * .8); } }; })],
    [ring(72, hv(.082, HP.y - .045, HP.z + .012), .01, (a, dx, dy, c) => { const i = Math.round(a / 2.399), k = i % 3 * 2.094, j = (i * .618 % 1 - .5) * .013; return { w: .0062, sway: .7, n: hv(Math.cos(a) * .7, -.35, .6).normalize(), s: hv(.98, 0, .1).normalize(), at: t => { const f = 1.05 - t * .5; return hv(c.x + .012 + (Math.sin(t * 24 + k) * .013 + j) * f, c.y - t * .27, c.z + .07 * Math.min(1, t * 3.5) + (Math.cos(t * 48 + k * 2) * .007 + dy) * f); } }; })], []];
  style.flat().forEach(m => { m.applyMatrix4(inv); B.Head.add(m); });

  const PT = hv(0, NY, NZ + .01).applyMatrix4(inv), BN = hv(0, NY, NZ).applyMatrix4(inv), BR = hv(.08, HP.y - .045, HP.z + .012).applyMatrix4(inv), BB = hv(0, HP.y + .02, HP.z - .05).applyMatrix4(inv); // where the loose hair is gathered
  const mv = addMover(g); const spA = new Spring(70, 7, .06), spB = new Spring(34, 4.2, .15), hand = new T.Group(); g.add(hand);
  let tie = 0, vel = 0, phase = 0, wSit = 0, wSwim = 0, wDance = 0, wHold = 0, pelvis = 0, breath = 0, exert = 0, blink = 1.5, blinkT = 0, sacT = 0, sx = 0, sy = 0, yawH = 0, pitH = 0, talk = 0, vis = null, visT = 0, expr = 'rest', exprT = 0, wet = 0, hitch = 0, stroke = 0; const lift = [0, 0], tgt = new T.Vector3(); let wJump = 0, crouch = 0, crV = 0, wTuck = 0, wLounge = 0, pTilt = 0, pLean = 0, pWide = 0, pFoot = 0, pBounce = 0; const arm = { L: { w: 0, t: new T.Vector3(.3, 1, .1), s: 0 }, R: { w: 0, t: new T.Vector3(-.3, 1, .1), s: 0 } }, foot = new T.Vector3(), skin = { top: new T.Color(1, 1, 1), bot: new T.Color(1, 1, 1), shoe: new T.Color(1, 1, 1) }; const curl = ['L', 'R'].map(k => [2, 3, 4].flatMap(n => ['', '1', '2'].map(j => B[k + '_Finger' + n + j])).filter(Boolean));
  const sideOf = () => { side.set(1, 0, 0).transformDirection(g.matrixWorld); fwd.set(0, 0, 1).transformDirection(g.matrixWorld); };
  // signed angle that turns a onto b around the axis n
  const pole = new T.Vector3(), pa = new T.Vector3(), pb = new T.Vector3(), ax = new T.Vector3(), twist = (a, b, n) => { pa.copy(a).addScaledVector(n, -a.dot(n)).normalize(); pb.copy(b).addScaledVector(n, -b.dot(n)).normalize(); return Math.atan2(ax.crossVectors(pa, pb).dot(n), pa.dot(pb)); };
  const at = (n, o) => o.setFromMatrixPosition(B[n].matrixWorld), hf = new T.Vector3(), ht = new T.Vector3(), wf = new T.Vector3();
  // point the fingers and roll the palm; the forearm takes half of the roll, like a real wrist
  const aimHand = (k, m, H, w, fore) => { const h = B[k + '_Hand']; ht.set(H[3] * m, H[4], H[5]).transformDirection(g.matrixWorld); const across = () => at(k + '_Finger1', v0).sub(at(k + '_Finger4', v3)); if (fore) { at(k + '_Hand', wf).sub(at(k + '_Forearm', v3)).normalize(); rotW(B[k + '_Forearm'], wf, twist(across(), ht, wf) * w); return; }
    hf.set(H[0] * m, H[1], H[2]).transformDirection(g.matrixWorld).normalize(); at(k + '_Finger2', wf).sub(at(k + '_Hand', v3)).normalize(); const an = Math.acos(clamp(wf.dot(hf), -1, 1)); if (an > .01) rotW(h, v3.crossVectors(wf, hf).normalize(), an * w); at(k + '_Finger2', wf).sub(at(k + '_Hand', v3)).normalize(); rotW(h, wf, twist(across(), ht, wf) * w); };
  const api = {
    g, body, hand, B, W, mv, meshes, gait, look: null, sit: false, dance: false, hold: false, swim: false, swimV: 0, mouth: null, pose: '', jump: 0, land: 0, tuck: false, lounge: false, air: false,
    get wet() { return wet; }, soak(v = 1) { wet = Math.max(wet, v); },
    setLook(i) { const o = LOOKS[i % LOOKS.length]; u.uTint.value.set(o.top ? 1 : 0, o.bot ? 1 : 0); u.uTop.value.set(o.top || 0xffffff); u.uBot.value.set(o.bot || 0xffffff); return o.n; },
    // an outfit from the wardrobe; colours fade over instead of popping
    wear(o) { u.uTint.value.set(o.top ? 1 : 0, o.bot ? 1 : 0); u.uTop.value.set(o.top || 0xffffff); u.uBot.value.set(o.bot || 0xffffff); const p = o.pat || 0, c = skin.shoe.set(o.acc ?? 0xf6efe4); u.uPat.value.set(p && !(o.top || o.bot) ? 0 : p, c.r, c.g, c.b); c.set(o.shoe ?? 0xffffff); u.uShoe.value.set(c.r, c.g, c.b, o.shoe === undefined ? 0 : 1); },
    setHair(i) { i %= HAIRS.length; style.forEach((l, k) => l.forEach(m => { m.visible = k === i; })); tie = i; return HAIRS[i]; },
    express(n, secs = 2.5) { expr = n; exprT = secs; }, say(secs = 1.6) { talk = secs; },
    // speed multiplier at this instant of the stride (root-motion curve)
    motion() { const a = gait.walk.curve, b = gait.run.curve, n = a.length, i = Math.floor(phase * n) % n, k = act.run.weight; return a[i] + (b[i] - a[i]) * k; },
    update(dt, speed, t) {
      vel += (speed - vel) * damp(dt, 10); const wl = gait.walk.v, rn = gait.run.v; wSit += ((api.sit ? 1 : 0) - wSit) * damp(dt, 6); wSwim += ((api.swim ? 1 : 0) - wSwim) * damp(dt, 5); wDance += ((api.dance ? 1 : 0) - wDance) * damp(dt, 6); wHold += ((api.hold && !api.pose ? 1 : 0) - wHold) * damp(dt, 8); wJump += ((api.air ? 1 : 0) - wJump) * damp(dt, api.air ? 11 : 16); wTuck += ((api.tuck ? 1 : 0) - wTuck) * damp(dt, 9); wLounge += ((api.lounge ? 1 : 0) - wLounge) * damp(dt, 4);
      const land = (1 - wSit) * (1 - wSwim), mvw = clamp(vel / (wl * .55), 0, 1), rw = clamp((vel - wl * 1.15) / (rn - wl * 1.15), 0, 1); const freq = vel / ((wl * gait.walk.D) * (1 - rw) + (rn * gait.run.D) * rw);
      phase = (phase + freq * dt) % 1; act.walk.time = phase * gait.walk.D; act.run.time = phase * gait.run.D; act.walk.timeScale = act.run.timeScale = 0; // both strides share one phase so blending never crosses the legs
      act.idle.weight = Math.max(.0001, (1 - mvw) * land + wSwim * (1 - wSit)); act.walk.weight = mvw * (1 - rw) * land; act.run.weight = mvw * rw * land; act.sit.weight = wSit; mx.update(dt); g.updateMatrixWorld(true); sideOf();

      /* pose layers */
      exert += ((vel > 3 || wSwim > .5 || wDance > .5 ? 1 : 0) - exert) * damp(dt, .25); breath += dt * (1.45 + exert * 2.6); const br = Math.sin(breath) * (.012 + exert * .016);
      body.rotation.x = 0; body.position.set(0, 0, 0);
      if (wDance > .01) { const b = t * 8.4; v0.copy(Y); rotW(B.Spine, v0, Math.sin(b) * .22 * wDance); rotW(B.Spine1, v3.copy(fwd), Math.sin(b * .5) * .16 * wDance); for (const s of [1, -1]) { const a = s > 0 ? B.L_UpperArm : B.R_UpperArm, f = s > 0 ? B.L_Forearm : B.R_Forearm; rotW(a, v3.copy(fwd), s * (1.5 + Math.sin(b + s) * .35) * wDance); rotW(f, v3.copy(fwd), s * (.9 + Math.sin(b * .5 + s * 2) * .4) * wDance); } body.position.y = Math.abs(Math.sin(b * .5)) * .035 * wDance; body.position.x = Math.sin(b * .5) * .05 * wDance; }
      if (wSwim > .01) { // freestyle when moving, treading water when still
        const go = clamp(api.swimV / 1.2, 0, 1); stroke += dt * (2.2 + go * 3.2); const pr = go * 1.32 * wSwim; body.rotation.x = pr; body.rotation.y = Math.sin(stroke) * .28 * go * wSwim; body.position.set(0, .12 * go * wSwim + 1.32 * (1 - Math.cos(pr)) * .98, -1.32 * Math.sin(pr) * .55); g.updateMatrixWorld(true); sideOf();
        for (const s of [1, -1]) { const a = s > 0 ? B.L_UpperArm : B.R_UpperArm, f = s > 0 ? B.L_Forearm : B.R_Forearm, th = s > 0 ? B.L_Thigh : B.R_Thigh, ca = s > 0 ? B.L_Calf : B.R_Calf, ph = stroke + (s > 0 ? 0 : Math.PI);
          rotW(a, v3.copy(side), -(ph % 6.2832) * go * wSwim); rotW(a, v3.copy(fwd), s * (.75 + Math.sin(stroke * 1.4) * .3) * (1 - go) * wSwim); rotW(f, v3.copy(side), -(.35 + .5 * Math.max(0, Math.sin(ph))) * wSwim); rotW(a, v3.copy(Y), s * Math.cos(stroke * 1.4) * .45 * (1 - go) * wSwim);
          const kick = Math.sin(stroke * (go > .4 ? 3 : 1.5) + (s > 0 ? 0 : Math.PI)); rotW(th, v3.copy(side), (kick * .26 - (1 - go) * .25) * wSwim); rotW(ca, v3.copy(side), (.25 + .22 * kick + (1 - go) * .4) * wSwim); }
      }
      if (wLounge > .01) { const k = wLounge; body.rotation.x = -.62 * k; body.position.set(0, .3 * k, .3 * k); g.updateMatrixWorld(true); sideOf(); for (const c of [B.L_Calf, B.R_Calf]) rotW(c, v3.copy(side), -.95 * k); for (const c of [B.L_Thigh, B.R_Thigh]) rotW(c, v3.copy(side), .22 * k); rotW(B.Head, v3.copy(side), .3 * k); }
      if (wJump > .01) { const k = wJump; rotW(B.L_Thigh, v3.copy(side), -.55 * k); rotW(B.L_Calf, v3.copy(side), .75 * k); rotW(B.R_Thigh, v3.copy(side), -.12 * k); rotW(B.R_Calf, v3.copy(side), .6 * k); for (const q of [1, -1]) { rotW(q > 0 ? B.L_UpperArm : B.R_UpperArm, v3.copy(fwd), q * .65 * k); rotW(q > 0 ? B.L_Forearm : B.R_Forearm, v3.copy(side), -.5 * k); } }
      if (wTuck > .01) { const k = wTuck; rotW(B.Spine, v3.copy(side), .5 * k); rotW(B.Spine1, v3.copy(side), .3 * k); for (const c of [B.L_Thigh, B.R_Thigh]) rotW(c, v3.copy(side), -2.05 * k); for (const c of [B.L_Calf, B.R_Calf]) rotW(c, v3.copy(side), 2.2 * k); for (const [q, a, f, h, c] of [[1, B.L_UpperArm, B.L_Forearm, B.L_Hand, B.L_Calf], [-1, B.R_UpperArm, B.R_Forearm, B.R_Hand, B.R_Calf]]) { tgt.setFromMatrixPosition(c.matrixWorld).addScaledVector(fwd, .06); v2.setFromMatrixPosition(h.matrixWorld).lerp(tgt, k); ik2(a, f, h, v2, fwd); } }
      if (wHold > .01) { rotW(B.R_UpperArm, v3.copy(side), -.45 * wHold); rotW(B.R_Forearm, v3.copy(side), -1.05 * wHold); }
      /* poses: arms reach their targets by inverse kinematics, the swivel turns the elbows out */
      { const p = POSES[api.pose] || NONE, on = api.pose && !api.swim ? 1 : 0, kp = damp(dt, 6), wv = p.wave ? Math.sin(t * 9) * .07 : 0; pTilt += ((p.tilt || 0) * on - pTilt) * kp; pLean += ((p.lean || 0) * on - pLean) * kp; pWide += ((p.wide || 0) * on - pWide) * kp; pFoot += ((p.f ? on : 0) - pFoot) * kp; pBounce += ((p.bounce ? on : 0) - pBounce) * kp;
        if (Math.abs(pLean) > .001) { rotW(B.Spine, v3.copy(fwd), pLean); rotW(B.Spine1, v3.copy(fwd), pLean); } if (Math.abs(pTilt) > .001) rotW(B.Head, v3.copy(fwd), pTilt); if (pBounce > .01) body.position.y += Math.abs(Math.sin(t * 6)) * .02 * pBounce;
        for (const k of ['L', 'R']) { const a = arm[k], g0 = on && p[k], u0 = B[k + '_UpperArm'], f0 = B[k + '_Forearm'], h0 = B[k + '_Hand']; a.w += ((g0 ? 1 : 0) - a.w) * kp; if (g0) { a.p = p; tgt.set(g0[0] + (k === 'R' ? wv : 0), g0[1] + br * .5, g0[2]); if (a.w < .1) a.t.copy(tgt); else a.t.lerp(tgt, damp(dt, 9)); a.s += ((p.s || 0) - a.s) * kp; } if (a.w < .01) continue; v2.copy(a.t); g.localToWorld(v2); v1.setFromMatrixPosition(h0.matrixWorld).lerp(v2, a.w); ik2(u0, f0, h0, v1, fwd); v2.setFromMatrixPosition(u0.matrixWorld); v1.sub(v2).normalize(); const m = k === 'L' ? 1 : -1; const pp = a.p; if (!pp.el) { rotW(u0, v1, -a.s * a.w * m); continue; }
          v0.setFromMatrixPosition(f0.matrixWorld).sub(v2); rotW(u0, v1, twist(v0, pole.set(pp.el[0] * m, pp.el[1], pp.el[2]).transformDirection(g.matrixWorld), v1) * a.w); const H = pp['h' + k]; if (H) { const w = clamp(a.w * 1.6 - .6, 0, 1); for (const half of [.5, 1]) aimHand(k, m, H, half * w, half < 1); } }
        if (pWide > .01) { rotW(B.L_Thigh, v3.copy(fwd), pWide); rotW(B.R_Thigh, v3.copy(fwd), -pWide); body.position.y -= pWide * .12; }
        if (pFoot > .01) { foot.setFromMatrixPosition(B.R_Foot.matrixWorld); if (p.f) tgt.set(...p.f); else tgt.set(-.1, .1, 0); g.localToWorld(tgt); foot.lerp(tgt, pFoot); ik2(B.R_Thigh, B.R_Calf, B.R_Foot, foot, fwd); v1.setFromMatrixPosition(B.R_Thigh.matrixWorld); v1.sub(foot).normalize(); rotW(B.R_Thigh, v1, 1.1 * pFoot); } }
      /* breathing */
      rotW(B.Spine2 || B.Spine1, side, -br * 1.4); rotW(B.Neck, side, br * 1.1); rotW(B.L_Clavicle, fwd, br * 1.6); rotW(B.R_Clavicle, fwd, -br * 1.6);

      /* foot placement on uneven ground */
      crV += ((api.land ? -7 * api.land : 0) * (api.land ? 1 : 0) - 0); api.land = 0; crV += (-crouch * 170 - crV * 20) * Math.min(dt, .033); crouch = clamp(crouch + crV * dt, -.16, .03);
      const fl = land * (1 - wDance) * (1 - wJump) * (1 - pFoot) * (1 - wTuck); if (fl > .5) { const base = groundY(g.position.x, g.position.z); let lo = 0; for (let i = 0; i < 2; i++) { v0.setFromMatrixPosition(feet[i].matrixWorld); const h = clamp(groundY(v0.x, v0.z) - base, -.3, .3); lift[i] += (h - lift[i]) * damp(dt, 14); lo = Math.min(lo, lift[i]); }
        pelvis += (lo - pelvis) * damp(dt, 12); if (Math.abs(pelvis) > .001 || Math.abs(crouch) > .003 || Math.abs(lift[0]) > .002 || Math.abs(lift[1]) > .002) { feet.forEach((f, i) => { (i ? v2 : v1).setFromMatrixPosition(f.matrixWorld); }); body.position.y += pelvis + crouch; g.updateMatrixWorld(true); v1.y += lift[0]; v2.y += lift[1]; ik2(B.L_Thigh, B.L_Calf, B.L_Foot, v1, fwd); ik2(B.R_Thigh, B.R_Calf, B.R_Foot, v2, fwd); } }

      /* head and eye tracking */
      sacT -= dt; if (sacT < 0) { sacT = .25 + R() * R() * 2.2; const big = R() < .3; sx = (R() - .5) * (big ? .22 : .05); sy = (R() - .5) * (big ? .1 : .03); if (big && R() < .4) blinkT = .0001; }
      v0.setFromMatrixPosition(B.Head.matrixWorld); let yw = 0, pt = 0; if (api.look && wSwim < .5) { v1.copy(api.look).sub(v0); const l = Math.hypot(v1.x, v1.z), y = wrap(Math.atan2(v1.x, v1.z) - Math.atan2(fwd.x, fwd.z)); if (Math.abs(y) < 1.9 && l > .15) { yw = clamp(y, -1.15, 1.15); pt = clamp(Math.atan2(v1.y - .05, l), -.6, .5); } }
      yawH += (yw - yawH) * damp(dt, 4.5); pitH += (pt - pitH) * damp(dt, 4.5); const nx = Math.sin(t * .37) * .03 + Math.sin(t * .91) * .015; rotW(B.Neck, Y, (yawH + nx) * .4); rotW(B.Head, Y, (yawH + nx) * .5); v3.crossVectors(Y, v2.copy(headF).applyQuaternion(q0.setFromRotationMatrix(m4.extractRotation(B.Head.matrixWorld)))).normalize(); rotW(B.Head, v3, -pitH * .8 + (wSwim > .5 ? -.7 * clamp(api.swimV, 0, 1) : 0));
      const ex = clamp(yw - yawH * .9 + sx, -.5, .5), ey = clamp(pt - pitH * .8 + sy, -.3, .3); for (const e of [B.LEye, B.REye]) if (e) { rotW(e, Y, ex); rotW(e, v3, -ey); }

      /* face */
      if (exprT > 0) { exprT -= dt; if (exprT <= 0) expr = 'rest'; } for (const n in goal) goal[n] = 0; const E = EXPR[expr] || EXPR.rest; for (const n in E) goal[n] = E[n];
      goal.EyeLookDownLeft = goal.EyeLookDownRight = Math.max(goal.EyeLookDownLeft, clamp(-ey * 2.4, 0, .7)); goal.EyeLookUpLeft = goal.EyeLookUpRight = clamp(ey * 2, 0, .6); goal.JawOpen = Math.max(goal.JawOpen, exert * (.05 + .05 * Math.sin(breath)));
      if (talk > 0) { talk -= dt; visT -= dt; if (visT <= 0) { visT = .07 + R() * .09; vis = R() < .16 ? null : VIS[Math.floor(R() * VIS.length)]; } if (vis) goal[vis] = Math.max(goal[vis], .75); }
      blink -= dt; if (blink < 0) { blink = 1.8 + R() * 4; blinkT = .0001; if (R() < .15) blink = .22; } let bl = 0; if (blinkT > 0) { blinkT += dt; const k = blinkT / .19; bl = k < .35 ? k / .35 : Math.max(0, 1 - (k - .35) / .65); if (k >= 1) blinkT = 0; }
      const kf = damp(dt, 13), kv = damp(dt, 22); for (const n in W) { W[n] += (goal[n] - W[n]) * (n[1] === '_' ? kv : kf); if (W[n] < .001) W[n] = 0; const w = n === 'EyeBlinkLeft' || n === 'EyeBlinkRight' ? Math.max(W[n], bl) : W[n]; for (let i = 0; i < faces.length; i++) faces[i].morphTargetInfluences[dict[n]] = w; }
      u.uWr.value.set(Math.max(W.BrowInnerUp, W.BrowOuterUpLeft), W.BrowDownLeft, Math.max(W.MouthSmileLeft, W.CheekSquintLeft) * .9);

      /* secondary motion */
      v0.setFromMatrixPosition(B.Head.matrixWorld); const dampH = 1 - wet * .55; uA.value.copy(spA.update(dt, v0, .016 * 60 * .045)).multiplyScalar(dampH); uB.value.copy(spB.update(dt, v0, .1)).multiplyScalar(dampH);
      if (tie) { v1.copy(tie === 3 ? BR : tie === 2 ? BN : tie === 4 ? BB : PT).applyMatrix4(B.Head.matrixWorld); u.uTie.value.set(v1.x, v1.y, v1.z, 1); } else u.uTie.value.w = 0;
      wet = Math.max(0, wet - dt / 45); u.uWetMe.value = Math.min(1, wet * 1.4);
      v0.setFromMatrixPosition(B.R_Hand.matrixWorld); g.worldToLocal(v0); hand.position.copy(v0);
    },
  };
  const m4 = new T.Matrix4(); api.setLook(0); return api;
}
