// Leka, Arwa's best friend: turns up at home and all over town, hangs out, sits at cafés, joins the photos,
// and once said something so funny that neither of them can talk about it.
import * as T from 'three';
import { camera } from './gfx.js';
import { A, person } from './assets.js';
import { dressLeka, LEKA } from './looks.js';
import { rotW, ik2, clamp, wrap } from './rig.js';
import { F1, F2 } from './mansion.js';
import { inPool } from './pool.js';
import { sky } from './sky.js';
import { save, keep } from './save.js';
import { beep } from './audio.js';
import { bubble, hushBubble, talking, joke } from './bubbles.js';
import { love } from './puffs.js';

const PI = Math.PI, R = Math.random, V = () => new T.Vector3(), ax = V(), tg = V(), pole = V(), last = {}, pick = a => { let s; do s = a[Math.floor(R() * a.length)]; while (a.length > 1 && s === last[a[0]]); last[a[0]] = s; return s; };
const HI = ['ARWAAAA!', 'there you are, bestie!', 'finally! I have so much to tell you', 'okay, you look amazing', 'I was just about to call you'], CHAT = ['okay so, you will not believe my day', 'we need a girls trip. I am not asking', 'I saw a bag today that has your name on it', 'tell me everything. start with the gossip', 'remind me why we ever do anything without snacks', 'you, me, coffee, now?', 'I am still wearing the bracelet you made', 'best friends means I get half of your fries'];
const FOLLOW = ['yesss, let\'s go', 'lead the way, bestie', 'I am coming, wait for my shoes'], BYE = ['text me when you get home!', 'okay, I will be around', 'love you, bye!'], SIT = ['ahh, my feet say thank you', 'so. gossip?', 'two coffees and zero stress, please', 'this is our table now'], PHOTO = ['wait, my good side!', 'say cheeeese', 'one normal, one silly', 'send me that one!'];
// what she said is never written anywhere, not even here
const AFTER = [['NO. do not start again', 'hahahaha STOP'], ['I had almost forgotten it!', 'I can\'t, I can\'t, I can\'t'], ['we swore to never repeat it', 'my stomach hurts hahaha'], ['why did you remind me', 'I am crying hahaha'], ['and the way everyone went quiet', 'don\'t LOOK at me hahaha']], END = [['Still classified', 'What Leka said stays between Arwa and Leka.'], ['Nobody will ever know', 'You had to be there.'], ['Top secret', 'The file on what Leka said is locked. They lost the key on purpose.'], ['Do not ask', 'They will only start laughing again.']], NOSY = ['what did Leka say?', 'nobody ever tells me what she said', 'you two are doing it again'];

export function makeLeka(G) {
  const { P, me, items, say } = G, o = { x: 0, y: 0, z: 0, h: 0, v: 0, p: null, on: false, spot: null, with: false, trail: [], path: [], wait: 6, wave: 0, lau: 0, talk: 0, cool: 0, memo: 9, side: 1, slow: 0, sit: 0, seat: null, gone: 0, gy: 0 };
  const dist = () => Math.hypot(o.x - P.x, o.z - P.z), home = () => P.y > 2.6 && Math.abs(P.x) < 46 && P.z < 15, level = () => Math.abs(o.y - P.y) < 1.3 && !G.driving, seen = () => { ax.set(o.x, o.y + 1, o.z).project(camera); return ax.z < 1 && Math.abs(ax.x) < 1.1 && Math.abs(ax.y) < 1.2; };
  const face = (x, z, dt, k = 6) => { o.h += wrap(Math.atan2(x - o.x, z - o.z) - o.h) * Math.min(1, dt * k); }, lv = (t, life = 3) => bubble('leka', t, v => v.set(o.x, o.gy + (o.sit > .5 ? 1.36 : 1.82), o.z), { life }), hv = (t, life = 3, cls = 'pop') => bubble('her', t, v => v.set(P.x, P.y + (G.sitting ? 1.45 : 1.86), P.z), { cls, life });
  const free = () => { if (o.spot) { if (o.spot.by === o) o.spot.by = null; o.spot = null; } o.seat = null; if (o.p) o.p.seated = 0; };
  // is one of the others standing here already?
  G.crowd = (x, z, me2) => [o, G.family?.moe, G.family?.az].some(q => q && q !== me2 && (q.p?.g.visible || q.vis) && Math.abs(q.y - P.y) < 1.3 && Math.hypot(q.x - x, q.z - z) < .6);
  // places in the house where she waits: x, z, floor
  const HOUSE = [[2.6, -1.8, F1], [8.4, -2.4, F1], [-2.8, 9.4, F1], [-9.2, -1, F1], [-12.6, 1.4, F1], [9.8, 1.4, F2], [-9.4, 1.6, F2], [4.9, -6.2, F2]];
  const put = (x, z, y, h) => { o.x = x; o.z = z; o.y = o.gy = y; if (h !== undefined) o.h = h; o.v = 0; o.path = []; o.trail = []; o.on = true; };
  const beside = (r = .95) => { for (let i = 0; i < 14; i++) { const a = P.h + PI / 2 * o.side + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .45, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; if (!G.blocked(x, z, .06, P.y) && !inPool(x, z) && !G.crowd(x, z, o) && Math.abs(G.groundAt(x, z, P.y + .2) - P.y) < .4) return [x, z]; } return null; };
  // somewhere sensible near Arwa but out of her sight, so nobody pops into the picture
  function appear() {
    free(); const px = G.driving ? G.pcar.x : P.x, pz = G.driving ? G.pcar.z : P.z, ok = (x, z, y) => { ax.set(x, y + 1, z); const d = Math.hypot(x - px, z - pz); ax.project(camera); return d > 5 && (d > 60 || ax.z > 1 || Math.abs(ax.x) > 1.15 || Math.abs(ax.y) > 1.25); };
    if (home() && !G.driving) { const l = HOUSE.filter(h => Math.abs(h[2] - P.y) < 2 && !G.blocked(h[0], h[1], .1, h[2])), h = pick(l.filter(q => ok(q[0], q[1], q[2]))) || null; if (!h) return false; put(h[0], h[1], h[2], R() * 6); o.wait = 5 + R() * 6; return true; }
    const l = G.people.spots.filter(s => !s.by && Math.hypot(s.x - px, s.z - pz) < 75 && ok(s.x, s.z, .2)).sort((a, b) => (Math.hypot(a.x - px, a.z - pz) - (a.k === 'cafe' ? 16 : 0)) - (Math.hypot(b.x - px, b.z - pz) - (b.k === 'cafe' ? 16 : 0))); const s = pick(l.slice(0, 3)); if (!s) return false; take(s, true); return true; }
  function take(s, jump) { free(); if (G.people.spots.includes(s)) { s.by = o; o.spot = s; } o.seat = s; if (jump) { put(s.x, s.z, G.groundAt(s.x, s.z, (s.y || 0) + .6), s.h); o.sit = s.sit ? 1 : 0; } if (s.sit && o.p) o.p.seated = 1; }

  /* ---------- the joke nobody else gets ---------- */
  let run = 0; const mystery = () => {
    if (o.lau > 0) return; const n = ++run, l = pick(AFTER), at = (s, f) => setTimeout(() => { if (n === run && o.on && level() && dist() < 9) f(); }, s * 1000); o.lau = 7.4; o.memo = 45 + R() * 40; hushBubble('memory'); if (!G.sitting) P.h = Math.atan2(o.x - P.x, o.z - P.z); me.express('surprise', 1.2); hv('ughh I cant forget what Leka said', 3.1);
    at(1.5, () => { me.pose = 'laugh'; me.express('joy', 6); lv(l[0], 2.5); }); at(3.4, () => { hv(l[1], 2.4); love((o.x + P.x) / 2, P.y + 1.4, (o.z + P.z) / 2, 4); }); at(4.6, () => lv(pick(['HAHAHA', 'hahahahaha', 'pfff hahaha']), 2)); at(5.6, () => { joke('party-popper', ...pick(END)); const m = G.family?.moe; if (m?.p?.g.visible && Math.hypot(m.x - P.x, m.z - P.z) < 7) bubble('moe', pick(NOSY), v => v.set(m.x, m.y + (m.p.seated ? 1.38 : 1.98), m.z), { life: 3 }); });
    setTimeout(() => { if (n === run && me.pose === 'laugh') me.pose = ''; }, 6900); G.feel('friend', { social: 22, fun: 24 }); save.leka = (save.leka || 0) + 1; keep(); };
  const it = { x: 0, z: 0, y: 0, r: 1.8, off: true, bias: .3, label: () => 'message-circle|chat with Leka', fn() { save.friends.leka = (save.friends.leka || 0) + 1; o.talk = 3; o.path = []; if (o.lau > 0) return; me.say(1.2); beep(640, .1, .03, 'triangle'); lv(pick(CHAT), 2.2); const n = run; setTimeout(() => { if (n === run && level() && dist() < 6 && !G.ui.open) mystery(); }, 2000); keep(); }, label2: () => (o.with ? 'hand|see you later, Leka' : 'users|hang out with Leka'), fn2() { o.with = !o.with; if (o.with) { free(); o.trail = []; o.path = []; lv(pick(FOLLOW)); G.feel('friend', { social: 14, fun: 8 }); say('Leka comes along. she walks with you and sits where you sit'); } else { o.wave = 2.6; o.wait = 9; lv(pick(BYE)); } } }; items.push(it);

  /* ---------- walking next to her, or in her footsteps where it is narrow ---------- */
  let lx = P.x, ly = P.y, lz = P.z;
  const step = (x, z, sp, dt) => { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz); if (d < .02) return 0; const e = wrap(Math.atan2(dx, dz) - o.h); o.h += e * Math.min(1, dt * 9); const v = Math.min(sp, d / dt); o.x += dx / d * v * dt; o.z += dz / d * v * dt; return v; };
  const clear = (x, z) => { const d = Math.hypot(x - o.x, z - o.z), n = Math.ceil(d / .2); for (let i = 1; i <= n; i++) { const u = i / n, a = o.x + (x - o.x) * u, b = o.z + (z - o.z) * u; if (G.blocked(a, b, -.06, o.y) || inPool(a, b) || Math.abs(G.groundAt(a, b, o.y + .3) - o.y) > .5) return false; } return true; };
  function follow(dt) {
    const jump = Math.hypot(P.x - lx, P.z - lz) > 2.5 || Math.abs(P.y - ly) > 2; if (jump) o.trail = []; else if (Math.hypot(P.x - lx, P.z - lz) > .3 && !me.swim && !inPool(P.x, P.z)) { o.trail.push([P.x, P.z, P.y]); if (o.trail.length > 90) o.trail.shift(); } if (jump || o.trail.at(-1)?.[0] === P.x) { lx = P.x; ly = P.y; lz = P.z; }
    const d = dist(); if (!o.on || d > 16 || Math.abs(P.y - o.y) > 1.6 && !o.trail.length || jump && d > 3.5) { if (me.swim || inPool(P.x, P.z) || G.lock && G.ui.open !== 'photo') return 0; const q = beside(); if (q) { free(); put(q[0], q[1], P.y, P.h); o.sit = 0; } return 0; }
    if (G.sitting) { if (!o.seat && !o.nos) { const s = chair(); if (s) { take(s); lv(pick(SIT)); G.feel('friend', { social: 10 }); } else o.nos = 1; } } else { o.nos = 0; if (o.seat) { free(); o.trail = []; } }
    if (o.seat) return sitDown(dt); if (inPool(P.x, P.z)) { face(P.x, P.z, dt); return 0; }
    const s = P.h + PI / 2 * o.side, tx = P.x + Math.sin(s) * .82, tz = P.z + Math.cos(s) * .82, pace = clamp(P.v + (d - .9) * 1.5, .7, 4.4); o.slow -= dt;
    if (o.slow < 0 && d < 4.5 && Math.abs(P.y - o.y) < .5) { if (!G.blocked(tx, tz, .02, P.y) && clear(tx, tz)) { o.trail = []; const m = Math.hypot(tx - o.x, tz - o.z); if (m > (P.v > .3 ? .08 : .7) && (d > .6 || P.v > .3)) return step(tx, tz, pace, dt); if (P.v < .3) face(P.x, P.z, dt, 4); return 0; } o.slow = .5; if (R() < .5) o.side = -o.side; }
    // the breadcrumbs: she has walked there, so it is always free
    let i = 0, b = 1e9; o.trail.forEach((q, k) => { const w = Math.hypot(q[0] - o.x, q[1] - o.z) + Math.abs(q[2] - o.y) * 2; if (w <= b) { b = w; i = k; } }); if (i > 0) o.trail.splice(0, i); const q = o.trail[0]; if (!q || d < 1) { if (P.v < .3) face(P.x, P.z, dt, 4); return 0; } if (Math.hypot(q[0] - o.x, q[1] - o.z) < .2) o.trail.shift(); return step(q[0], q[1], pace, dt); }
  // a free seat close to Arwa's own
  function chair() { const S = G.sitting; if (!S || S.lie) return null; const near = (x, z, r) => { const d = Math.hypot(x - S.x, z - S.z); return d > .5 && d < r; }, m = G.family?.moe; if (Math.abs(P.y - F1) < .9 && Math.abs(S.z - 1.25) < .4 && S.x > 12 && S.x < 16.2) { const x = [12.6, 14.1, 15.6].filter(x => Math.abs(x - S.x) > .9 && !(m?.seat && Math.abs(m.x - x) < .9)).sort((a, b) => Math.abs(a - S.x) - Math.abs(b - S.x))[0]; return x ? { x, z: 1.25, h: PI, y: F1 - .39, sit: 1, abs: 1 } : null; }
    return G.people.spots.filter(s => s.sit && !s.by && near(s.x, s.z, 2.4) && Math.abs(P.y - .2) < 1.2).sort((a, b) => Math.hypot(a.x - S.x, a.z - S.z) - Math.hypot(b.x - S.x, b.z - S.z))[0] || null; }
  function sitDown(dt) { const s = o.seat, k = Math.min(1, dt * 5); o.x += (s.x - o.x) * k; o.z += (s.z - o.z) * k; o.h += wrap(s.h - o.h) * k; if (o.p && s.sit) o.p.seated = 1; return 0; }

  /* ---------- left to herself ---------- */
  function idle(dt) {
    if (o.seat) return sitDown(dt); o.wait -= dt; const d = dist(); if (level() && d < 4 && !o.path.length) face(P.x, P.z, dt, 4);
    if (o.path.length) { const q = o.path[0], dx = q[0] - o.x, dz = q[1] - o.z; if (Math.hypot(dx, dz) < .2) { o.path.shift(); return 1; } if (level() && d < .7) return 0; const v = step(q[0], q[1], 1.2, dt); if (G.blocked(o.x, o.z, -.16, o.y)) { if ((o.stuck = (o.stuck || 0) + dt) > .6) { o.path = []; o.stuck = 0; } } else o.stuck = 0; return v; }
    if (o.wait < 0 && home() && o.lau <= 0) { o.wait = 9 + R() * 14; const h = level() && R() < .5 && d > 3 && !G.sitting ? beside(1.5) : pick(HOUSE.filter(q => Math.abs(q[2] - o.y) < 1)); if (h) o.path = G.navs[o.y > F2 - 1 ? 2 : 1].path(o.x, o.z, h[0], h[1])?.slice(1) || []; } return 0; }

  /* ---------- body language on top of the walk, idle and sit clips ---------- */
  // the clips do not move every bone of the face, so those start from their rest position each frame
  let rest = []; const relax = () => { for (const [b, p, q] of rest) { b.position.copy(p); b.quaternion.copy(q); } };
  function act(dt, t) {
    const B = o.p.B, g = o.p.g; o.wave = Math.max(0, o.wave - dt); o.talk = Math.max(0, o.talk - dt); const goal = (k, v) => (o[k] = (o[k] || 0) + (v - (o[k] || 0)) * Math.min(1, dt * 6)), L = goal('kl', o.lau > 0 && o.lau < 5.9 ? 1 : 0), W = goal('kw', o.wave > 0 && !L ? 1 : 0), K = goal('kt', (o.talk > 0 || talking('leka')) && L < .3 && W < .3 ? 1 : 0), F = goal('kf', G.group?.on && level() ? 1 : 0); if (L + W + K + F < .01 && !(level() && dist() < 6)) return;
    g.updateMatrixWorld(true); const side = pole.set(1, 0, 0).transformDirection(g.matrixWorld).clone(), fwd = V().set(0, 0, 1).transformDirection(g.matrixWorld), at = (x, y, z) => g.localToWorld(tg.set(x, y, z)), hand = (k, x, y, z, w) => { const h = B[k + '_Hand']; at(x, y, z); ax.setFromMatrixPosition(h.matrixWorld).lerp(tg, w); tg.copy(ax); ik2(B[k + '_UpperArm'], B[k + '_Forearm'], h, tg, fwd); };
    const low = o.sit * .42;
    if (L > .01) { const s = Math.sin(t * 21), big = Math.sin(t * 2.1); rotW(B.Spine1, side, (.12 + .2 * Math.max(0, big) + s * .022) * L); rotW(B.Spine2, side, s * .03 * L); rotW(B.Neck, side, (-.12 + .22 * big + s * .025) * L); hand('L', .03, 1.08 - low, .2, L); hand('R', -.05, 1.44 - low - .05 * Math.max(0, big), .21 + .04 * Math.max(0, big), L); for (const k of ['L', 'R']) rotW(B[k + '_Clavicle'], fwd, (k === 'L' ? 1 : -1) * (.06 + s * .05) * L); }
    if (W > .01) hand('R', -.36 + Math.sin(t * 9) * .08, 1.6 - low, .16, W); if (F > .01 && L < .3) hand('R', -.3, 1.56 - low, .2, F); if (K > .01) { hand('R', -.2 + Math.sin(t * 2.7) * .05, 1.12 - low + Math.sin(t * 3.9) * .05, .3, K * .9); rotW(B.Head, side, Math.sin(t * 5.2) * .035 * K); }
    if (level() && dist() < 6 && !(F > .5)) { const y = clamp(wrap(Math.atan2(P.x - o.x, P.z - o.z) - o.h), -.9, .9); goal('ky', y); } else goal('ky', 0); if (Math.abs(o.ky) > .01) { ax.set(0, 1, 0); rotW(B.Neck, ax, o.ky * .4); rotW(B.Head, ax, o.ky * .4); }
    // a real laugh needs the mouth: the jaw drops with every ha, the corners go up
    const J = L * (.16 + .1 * Math.max(0, Math.sin(t * 21))) + (K > .3 && talking('leka') ? .05 + .05 * Math.sin(t * 17) : 0); if (J > .005) rotW(B.MJaw, side, J); const up = Math.max(L, F, W * .8) * .007; if (up > .0004) for (const k of ['LMouthCorner', 'RMouthCorner']) { const b = B[k]; if (!b) continue; ax.setFromMatrixPosition(b.matrixWorld); ax.y += up; ax.addScaledVector(side, (k[0] === 'L' ? .3 : -.3) * up); b.position.copy(b.parent.worldToLocal(ax)); b.updateMatrixWorld(true); } }

  function update(dt, t) {
    if (!o.p) { if (!A.Female_Adult_05) return; o.p = person('Female_Adult_05', dressLeka); o.p.g.visible = false; rest = ['MJaw', 'LMouthCorner', 'RMouthCorner', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Clavicle', 'R_Clavicle'].map(k => o.p.B[k]).filter(Boolean).map(b => [b, b.position.clone(), b.quaternion.clone()]); }
    const px = G.driving ? G.pcar.x : P.x, pz = G.driving ? G.pcar.z : P.z, up = sky.hour > 8.5 && sky.hour < 22.5, d = Math.hypot(o.x - px, o.z - pz); o.cool -= dt; o.lau = Math.max(0, o.lau - dt); if (o.lau <= 0) o.memo -= dt;
    let want = 0; if (o.with) { if (G.driving) { o.on = false; free(); lx = P.x; lz = P.z; } else if (G.group?.on && o.on) want = pose(dt); else want = follow(dt); }
    else if (o.on) { const far = d > 85 || (home() && !G.driving) !== (o.y > 2.6) || o.y > 2.6 && Math.abs(o.y - P.y) > 2.4; o.gone = far || !up ? o.gone + dt : 0; if (o.gone > (far ? 3 : 1) && (!seen() || d > 60)) { o.on = false; o.gone = 0; free(); o.wait = 2; } else want = G.group?.on && level() ? pose(dt) : idle(dt); }
    else if (up && (!G.hidTown || home()) && (o.wait -= dt) < 0) { o.wait = 1.5; appear(); }
    if (o.lau > 0 && level() && !o.seat) { want = 0; face(P.x, P.z, dt); }
    o.v += (want - o.v) * Math.min(1, dt * 8); const g = o.p.g, vis = o.on && (!G.hidTown || o.y > 2.6) && d < 60; if (!o.p.g.visible && vis || !vis) g.userData.look(sky.day + (save.lekaLook || 0)); g.visible = vis; it.off = !vis || !level() || d > 4; it.x = o.x; it.z = o.z; it.y = P.y; if (!vis) { hushBubble('memory'); return; }
    const s = o.seat, fl = s?.abs ? s.y : G.groundAt(o.x, o.z, o.y + .3); if (!s?.abs) o.y = fl; o.gy = Math.abs(o.gy - fl) > 1 ? fl : o.gy + (fl - o.gy) * Math.min(1, dt * 10); o.sit += ((s?.sit ? 1 : 0) - o.sit) * Math.min(1, dt * 5); g.position.set(o.x, o.gy + (s && !s.abs ? o.sit * ((s.y || .16) - .14) : 0), o.z); g.rotation.y = o.h; relax(); o.p.update(dt, o.v > .15 ? 1 : 0, clamp(o.v / 1.28, .5, 2.4)); act(dt, t);
    if (!level()) return; if (d < 6.5 && o.cool < 0 && !G.ui.open && o.lau <= 0) { o.cool = o.with ? 60 : 45; if (!o.with) { o.wave = 2.6; lv(pick(HI)); } else if (!talking('leka')) lv(pick(CHAT)); }
    // a thought bubble that can be tapped
    if (o.memo < 0 && d < 5 && !G.ui.open && !me.pose && !G.group?.on) { o.memo = 30; bubble('memory', 'remember what Leka said?', v => v.set((o.x + P.x) / 2, P.y + (G.sitting ? 1.75 : 2.2), (o.z + P.z) / 2), { cls: 'memo', life: 14, tap: mystery }); } }
  function pose(dt) { free(); const q = G.group.slots[0]; if (!q) return 0; const m = Math.hypot(q[0] - o.x, q[1] - o.z); if (m > .06) return step(q[0], q[1], clamp(m * 2.5, .8, 3), dt); o.h += wrap(P.h - o.h) * Math.min(1, dt * 7); return 0; }
  // photo time: everyone who is close gets a place around Arwa
  G.gather = () => { const c = Math.cos(P.h), s = Math.sin(P.h), at = (r, f) => { for (const k of [1, .85, 1.2]) { const x = P.x + c * r * k + s * f, z = P.z - s * r * k + c * f; if (!G.blocked(x, z, -.04, P.y) && !inPool(x, z) && Math.abs(G.groundAt(x, z, P.y + .2) - P.y) < .3) return [x, z]; } return null; }, F = G.family, near = q => q && Math.abs(q.y - P.y) < 1.3 && Math.hypot(q.x - P.x, q.z - P.z) < 8; if (G.sitting) return 0; const l = [o.on && near(o) ? at(.62, -.06) : null, F?.moe.p?.g.visible && near(F.moe) ? at(-.66, -.1) : null, F?.az.vis && near(F.az) ? at(-.3, .42) : null]; if (!l.some(Boolean)) return 0; G.group = { on: true, slots: l }; if (l[0]) lv(pick(PHOTO)); return l.filter(Boolean).length; };
  G.scatterGroup = () => { G.group = null; };
  return { o, mystery, appear, looks: LEKA, update, draw(g, X, Z, W) { if (!o.on || o.y > 2.6) return; const x = X(o.x), y = Z(o.z); if (Math.hypot(x - W / 2, y - W / 2) > W / 2) return; g.fillStyle = '#ff9fbd'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } };
}
