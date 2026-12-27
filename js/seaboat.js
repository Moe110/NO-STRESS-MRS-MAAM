// Her little car under the sea: a speedboat on wheels. It drives over the sand, floats up anything steep, slides along buildings
// and carries whoever came along. The model is credited in CREDITS.md; the driving is made here.
import * as T from 'three';
import { scene } from './gfx.js';
import { glide, putter } from './seasound.js';

const PI = Math.PI, R = Math.random, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (k, dt) => 1 - Math.exp(-k * dt), OZ = 3000, BIG = 1.45;
// places on board (left, up, forward): behind the wheel, next to it, a small one standing, and pets on the back and the bow
const SEAT = [.34, .33, -.33], SIDE = [-.34, .33, -.33], KID = [-.34, .57, -.06], DECK = [[0, -1.2], [.27, .85], [-.27, .85], [0, 1.4]];

export function makeBoat(G, S) {
  const { P, me, say } = G, b = { x: 0, y: 0, z: 0, h: 0, v: 0, vy: 0, st: 0, p: 0, r: 0 }, at = new T.Vector3(), ray = new T.Raycaster(), e = new T.Euler(0, 0, 0, 'YXZ'), kmh = document.getElementById('kmh'), hopB = document.getElementById('pHand'), decks = [], way = { side: 1, t: 0 }; let g = null, on = false, parts = {}, wheel = 0, spin = 0, crew = new Map(), hopIcon = '', hits = 0, home = null;
  const item = { x: 0, y: 0, z: 0, r: 3, label: () => (on ? 'door-open|get out of the boat' : 'car|hop into the boat'), fn: () => (on ? out() : ride()), label2: () => 'megaphone|honk', fn2: honk, off: true };
  function honk() { glide(196, 185, .5, .13, 'sawtooth', { vib: 14, at: b }); glide(294, 277, .5, .09, 'sawtooth', { vib: 14, at: b }); for (let i = 0; i < 5; i++) S.bub.add(b.x + Math.sin(b.h) * 2, b.y + 1 + R() * .3, b.z + Math.cos(b.h) * 2, .04 + R() * .06, .5, 2.4); }

  /* ---------- the model: every turning part gets its own axle ---------- */
  async function load() {
    const f = await S.file('sea_boat'); if (g || !S.on()) return; g = new T.Group(); g.rotation.order = 'YXZ'; const hull = f.scene; hull.rotation.y = 0; hull.updateMatrixWorld(true); parts = {}; // the bow of the model looks backwards, so it is turned round below
    for (const o of [...hull.children]) { if (!/^(left|right|back|steer)$/.test(o.name)) continue; const c = new T.Box3().setFromObject(o).getCenter(new T.Vector3()), q = new T.Group(); q.position.copy(c); q.rotation.order = 'YXZ'; hull.add(q); q.add(o); o.position.sub(c); parts[o.name] = q; } hull.rotation.y = PI; g.add(hull); g.updateMatrixWorld(true);
    decks.length = 0; for (const [x, z] of DECK) { ray.set(at.set(x, 4, z), new T.Vector3(0, -1, 0)); const h = ray.intersectObject(g, true)[0]; decks.push([x, h ? h.point.y : 1, z]); }
  }
  // is there room for the whole boat here?
  const free = (x, z) => { const q = S.grid; return !q.edge(x, z) && q.room(x, z) >= BIG; };
  const flat = (x, z) => { const q = S.grid, y = q.ground(x, z); for (let i = 0; i < 16; i++) { const r = i < 8 ? 2 : 1, X = x + Math.sin(i * .785) * r, Z = z + Math.cos(i * .785) * r; if (Math.abs(q.ground(X, Z) - y) > .7 || q.soft[q.at(X, Z)]) return false; } return true; };
  function room(x, z, r0 = 0) { for (const lvl of [1, 0]) for (let r = r0; r < r0 + 16; r += .6) for (let i = 0; i < 16; i++) { const a = i * .3927 + r, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (free(X, Z) && (!lvl || flat(X, Z))) return [X, Z]; } return S.grid.free(x, z); }
  function place(x, z, h, r = 0) { const [X, Z] = room(x, z, r); Object.assign(b, { x: X, z: Z + OZ, h, v: 0, vy: 0, p: 0, r: 0, y: S.grid.ground(X, Z) }); }
  function pose() { g.position.set(b.x, b.y, b.z); g.rotation.set(b.p, b.h, b.r); if (parts.steer) parts.steer.rotation.z = b.st * 1.5; for (const k of ['left', 'right']) if (parts[k]) parts[k].rotation.x = -wheel; if (parts.back) parts.back.rotation.set(-wheel, b.st * .5, 0); g.updateMatrixWorld(true); item.x = b.x; item.y = on ? P.y : b.y; item.z = b.z; item.bias = on ? 100 : 0; }

  /* ---------- in and out ---------- */
  function ride() {
    if (!g || on || G.lock) return; if (G.held) return say('both hands on the wheel, please. put that away first'); on = true; me.pose = 'drive'; P.v = P.vy = 0; home = null; hopIcon = hopB.innerHTML; hopB.innerHTML = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 11-5-5-5 5M17 18l-5-5-5 5"/></svg>'; hopB.setAttribute('aria-label', 'Float up');
    crew.clear(); let d = 0; for (const o of S.pals) if (o.person && ![...crew.values()].includes(SIDE) && ![...crew.values()].includes(KID)) crew.set(o, o.id === 'az' ? KID : SIDE); else if (!o.person && d < decks.length) crew.set(o, decks[d++]);
    for (const o of S.pals) { const s = crew.get(o); if (s === SIDE) o.sit?.(1); if (!s) { o.g.visible = o.h.visible = false; S.bub.burst(o.x, o.y + .5, o.z, 8, .3); } }
    S.bub.burst(b.x, b.y + .8, b.z, 22, 1); glide(120, 300, .35, .07, 'triangle'); say(matchMedia('(pointer:coarse)').matches ? 'hold gas and turn the wheel. the round button floats you up' : 'W and S drive, A and D steer, space floats up, F honks, E gets out');
  }
  function out(quiet) {
    if (!on) return; on = false; b.v = 0; if (me.pose === 'drive') me.pose = ''; hopB.innerHTML = hopIcon; hopB.setAttribute('aria-label', 'Handbrake'); putter(false); for (const o of crew.keys()) o.sit?.(0); crew.clear(); for (const o of S.pals) o.g.visible = o.h.visible = true;
    const x = b.x, z = b.z - OZ, cs = Math.cos(b.h), sn = Math.sin(b.h); let spot = null; for (const [u, w] of [[-1.7, -.3], [1.7, -.3], [0, 2.9], [0, -2.9]]) { const X = x + cs * u + sn * w, Z = z - sn * u + cs * w; if (!S.grid.edge(X, Z) && Math.abs(S.grid.ground(X, Z) - b.y) < 3) { spot = [X, Z]; break; } } spot ??= S.grid.free(x, z, 1.6);
    P.x = spot[0]; P.z = spot[1] + OZ; P.y = Math.max(S.grid.ground(...spot), Math.min(b.y, S.grid.ground(...spot) + 3)); P.h = b.h; P.v = P.vy = 0; me.g.position.set(P.x, P.y, P.z); me.g.rotation.set(0, P.h, 0); S.pals.forEach((o, i) => S.beside(o, i)); if (!quiet) { glide(300, 130, .3, .06, 'triangle'); say('parked. nobody can tow a boat down here'); }
  }
  // it comes when it is called
  function call() { if (!g) return say('the boat has not arrived yet. give it a moment'); if (on) return; place(P.x + Math.sin(P.h) * 1, P.z - OZ + Math.cos(P.h) * 1, P.h + PI / 2, 3.2); S.bub.burst(b.x, b.y + .6, b.z, 34, 1.2); honk(); say('your boat drives itself over. nobody asks how'); }

  /* ---------- driving ---------- */
  function drive(dt) {
    if (!on) return; const k = G.keys, D = window.DR, dead = G.lock || G.busy, go = dead ? 0 : clamp((k.w ? 1 : 0) - (k.s ? 1 : 0) + D.g - D.b, -1, 1), st = dead ? 0 : clamp((k.a ? 1 : 0) - (k.d ? 1 : 0) + D.s, -1, 1), q = S.grid; b.st += (st - b.st) * ease(8, dt);
    const top = go > 0 ? 15 : 5, want = go * top, rate = go === 0 ? 1.1 : go * b.v < 0 ? 4.5 : go > 0 ? 1.15 : 2; b.v += (want - b.v) * ease(rate, dt); if (dead) b.v *= Math.exp(-dt * 3); if (Math.abs(b.v) < .04 && !go) b.v = 0;
    b.h += b.st * clamp(b.v / 4, -1, 1) * 1.75 / (1 + Math.abs(b.v) * .035) * dt; const hop = !dead && (k[' '] || D.h);
    // forward in short steps, and along the wall when there is one
    const n = Math.max(1, Math.ceil(Math.abs(b.v) * dt / .2)), s = Math.abs(b.v) * dt / n, dir = b.v < 0 ? PI : 0; for (let i = 0; i < n && s; i++) { const w = q.slide(b.x, b.z - OZ, b.h + dir, s, BIG, way, dt / n); b.x = w[0]; b.z = w[1] + OZ; if (w[3]) { const turn = Math.atan2(Math.sin(w[2] - b.h - dir), Math.cos(w[2] - b.h - dir)); if (Math.abs(b.v) > 6 && w[3] > .7) bump(); b.h += turn * Math.min(1, dt / n * 5); b.v *= 1 - Math.min(1, dt / n * w[3] * 2.2); } }
    // the ground under both ends and just ahead: the boat rises over a ledge before its nose reaches it, and sinks slowly on the far side
    const x = b.x, z = b.z - OZ, fx = Math.sin(b.h), fz = Math.cos(b.h), f = u => q.ground(clamp(x + fx * u, q.o.x0 + 1, q.o.x1 - 1), clamp(z + fz * u, q.o.z0 + 1, q.o.z1 - 1)), l = u => q.ground(x + fz * u, z - fx * u), ok = y => (y > -50 ? y : b.y), mid = ok(f(0)), fr = ok(f(1.3)), bk = ok(f(-1.2)), floor = Math.max(mid, (fr + bk) / 2), ahead = Math.max(floor, ok(f(Math.sign(b.v) * (1.9 + Math.abs(b.v) * .22))), ok(f(Math.sign(b.v) * (1.9 + Math.abs(b.v) * .5))) - .4), gap = ahead - b.y;
    if (gap > .55) { b.vy += (clamp(gap * 5, 3, 11) - b.vy) * ease(9, dt); if (gap > 2) b.v *= Math.exp(-dt * 1.6); } else if (hop && b.y < floor + 7) b.vy += (4.2 - b.vy) * ease(6, dt); else b.vy = Math.min(b.vy, hop ? 9 : 2.2) - 5.5 * dt; b.vy = Math.max(b.vy, -5); b.y += b.vy * dt; let air = b.y > floor + .12;
    if (b.y <= floor) { if (b.vy < -2) { glide(150, 60, .22, .1, 'sine'); S.bub.burst(b.x, b.y + .2, b.z, 14, .9); } b.y += (floor - b.y) * ease(gap > .55 ? 8 : 20, dt); if (b.y < floor - .5) b.y = floor - .5; b.vy = Math.max(0, b.vy); }
    const pt = air ? clamp(-b.vy * .07, -.4, .35) : clamp(Math.atan2(bk - fr, 2.5), -.5, .5) - go * .03, rt = air ? -b.st * .16 : clamp(Math.atan2(ok(l(.7)) - ok(l(-.7)), 1.4), -.35, .35) - b.st * Math.min(1, Math.abs(b.v) / 9) * .09; b.p += (pt - b.p) * ease(7, dt); b.r += (rt - b.r) * ease(7, dt); wheel += b.v * dt / .16; pose();
    // she sits behind the wheel and everything that asks "where is she" gets the seat
    at.set(...SEAT); g.localToWorld(at); P.x = at.x; P.y = at.y; P.z = at.z; P.h = b.h; P.v = 0; P.vy = 0; item.y = P.y;
    const n1 = Math.round(Math.abs(b.v) * 3.6); if (kmh.last !== n1) { kmh.last = n1; kmh.textContent = n1; } putter(true, Math.abs(b.v) / 15, Math.max(0, go), air); hits = Math.max(0, hits - dt);
    spin -= dt * (2 + Math.abs(b.v) * 1.6 + (hop ? 8 : 0)); while (spin < 0) { spin += 1; S.bub.add(b.x - fx * 2.1 + (R() - .5) * .5, b.y + .3 + R() * .4, b.z - fz * 2.1 + (R() - .5) * .5, .02 + R() * .07, .5, 1.8, -fx * b.v * .12, -fz * b.v * .12); }
  }
  function bump() { if (hits > 0) return; hits = .8; glide(240, 90, .25, .12, 'triangle', { vib: 20 }); S.bub.burst(b.x + Math.sin(b.h) * 1.8, b.y + .8, b.z + Math.cos(b.h) * 1.8, 18, .6); me.express('surprise', 1); }
  // everybody on board keeps their place, and tips and turns with the boat
  function carry(dt, put) { for (const o of S.pals) { const s = crew.get(o); if (!s) continue; at.set(...s); g.localToWorld(at); o.x = at.x; o.y = at.y; o.z = at.z; o.h0 = b.h; o.v = 0; o.vy = 0; o.move(dt, o); o.g.position.copy(at); o.g.quaternion.copy(g.quaternion); put(o); } }
  return { b, item, load, ride, out, call, drive, carry, honk, get on() { return on; }, get g() { return g; }, get quat() { return g.quaternion; },
    enter() { if (!g) return; const [x, z, h] = home || [-8.5, -13.5, .9]; if (!home) place(x, z, h); else Object.assign(b, { x, z, h }); scene.add(g); item.off = false; S.items.push(item); pose(); },
    leave() { out(true); item.off = true; if (g?.parent) { home = [b.x, b.z, b.h]; scene.remove(g); } }, end() { g = null; home = null; parts = {}; },
    still(dt) { if (g?.parent && !on) { const f = S.grid.ground(b.x, b.z - OZ); b.y += (f - b.y) * ease(3, dt); b.p *= 1 - ease(2, dt); b.r *= 1 - ease(2, dt); pose(); } if (g?.parent) { const y = S.grid.ground(b.x, b.z - OZ); for (const u of [.8, -.8]) S.shad.add(b.x + Math.sin(b.h) * u, y, b.z + Math.cos(b.h) * u, clamp(1.15 - (b.y - y) * .1, .4, 1.15)); } } };
}
