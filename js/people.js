// The neighbours: homes, a daily routine, A* routes along pavements and crossings, small talk and friendship.
import * as T from 'three';
import { PEOPLE, person, morePeople } from './assets.js';
import { camera } from './gfx.js';
import { QUAL } from './materials.js';
import { groundY } from './city.js';
import { walkRoute, gate } from './nav.js';
import { rotW } from './rig.js';
import { sky } from './sky.js';
import { save, keep } from './save.js';
import { beep } from './audio.js';

const R = Math.random, pick = a => a[Math.floor(R() * a.length)], clamp = (v, a, b) => (v < a ? a : v > b ? b : v), v = new T.Vector3(), ax = new T.Vector3();
// in the order of PEOPLE: the first six are her people (phones only load six; Moe and Leka have files of their own), the rest are neighbours
const NAMES = ['Inas', 'Mohamed', 'Rania', 'Moe', 'Leka', 'Malek', 'Sofia', 'Layla', 'Adam'], MOM = 'Rania';
const MOMS = ['habibti, did you eat today?', 'you look beautiful. are you warm enough?', 'call me when you get home, okay?', 'I made your favorite, come over later', 'I am so proud of you, you know that?', 'drive slowly in that car, please'];
const TALK = {
  morning: ['good morning! the light is so soft today', 'I am off to get coffee. it is that kind of morning', 'did you sleep well? you look rested'], day: ['the fountain sounds lovely today', 'I walked past three parks and still want another', 'the café has a new berry smoothie, you should try it', 'nice car! does the roof really open?'], evening: ['golden hour is the best hour', 'I am taking the long way home on purpose', 'the fairy lights come on soon, wait for it'], night: ['look up, the stars are out', 'quiet streets, good thoughts', 'one more lap around the block, then bed'], rain: ['cozy weather, right?', 'I love the sound of rain on leaves', 'forgot my umbrella and I do not even mind'],
};
export function makePeople(G, cafe) {
  const max = QUAL.low ? 6 : 9, list = [], { P, traffic, items, city } = G, homes = [...city.homes].map(h => [h.x, h.z]);
  // places to be, each with the way in from the pavement
  const f = city.fount, door = [[0, 37.6], [0, 54.6]], spots = [];
  for (const [x, z, h] of [[-6.5, 62.72, Math.PI], [-6.5, 57.28, 0], [6.5, 57.28, 0]]) spots.push({ x: f.x + x, z: f.z + z - 60, h, y: .16, sit: 1, via: [...door, [x * .55, 54.8 + (z > 60 ? 0 : 0)], ...(z > 60 ? [[-4.6, 60], [-4.8, 63.4]] : [])], k: 'park' });
  for (let i = 0; i < 4; i++) { const a = -.9 + i * .6; spots.push({ x: f.x + Math.sin(a) * 4.4, z: f.z - Math.cos(a) * 4.4, h: Math.PI * 2 - a, via: door, k: 'park' }); }
  for (const s of cafe.seats) spots.push({ ...s, sit: 1, via: [...door, [9.6, 55.8]], k: 'cafe' }); spots.push({ x: 16.9, z: 50.9, h: Math.PI, via: [...door, [9.6, 55.8]], k: 'cafe' });
  spots.push({ x: -14, z: 22.9, h: Math.PI, k: 'kiosk' }, { x: 14.2, z: 22.7, h: Math.PI, k: 'kiosk' });
  const near = (x, z, r) => homes.filter(h => Math.hypot(h[0] - x, h[1] - z) < r);
  function make(model, i) { const p = person(model), o = { p, name: NAMES[PEOPLE.indexOf(model)], id: model, x: 0, z: 0, h: 0, v: 0, path: [], state: 'home', wait: i * 2 + R() * 4, off: 0, talk: 0, stuck: 0, shift: (R() - .5) * 1.6, owl: i % 4 === 1, spot: null, y: 0, seat: 0, look: 0 };
    o.walker = { x: 0, z: 0, road: 0 }; traffic.walkers.push(o.walker); const near0 = near(0, 60, 120); o.home = pick(near0.length ? near0 : homes) || [30, 45]; p.g.visible = false; o.it = { x: 0, z: 0, r: 2, off: true, person: o, label: () => 'message-circle|chat with ' + (o.name === MOM ? 'mom' : o.name), fn() { chat(o); } }; items.push(o.it); list.push(o);
    if (i < 4) { arrive(o, freeSpot('park') || freeSpot('cafe') || spots[0], true); } }
  const freeSpot = k => { const x = G.driving ? G.pcar.x : P.x, z = G.driving ? G.pcar.z : P.z, l = spots.filter(q => q.k === k && !q.by && !(Math.abs(q.x - x) < 1 && Math.abs(q.z - z) < 1)).map(q => [Math.hypot(q.x - x, q.z - z) * (.6 + R() * .8), q]).sort((a, b) => a[0] - b[0]); return l.length ? pick(l.slice(0, 5))[1] : null; };
  function routine(o) { // what this person feels like at this hour
    const h = (sky.hour + o.shift + 24) % 24; if (h < 6.5 || h > (o.owl ? 24 : 22)) return o.owl && R() < .5 ? 'stroll' : 'home'; if (sky.rain && R() < .5) return R() < .5 ? 'home' : 'cafe';
    return h < 9 ? pick(['kiosk', 'cafe', 'stroll']) : h < 12 ? pick(['stroll', 'visit', 'park']) : h < 14 ? pick(['cafe', 'cafe', 'park']) : h < 17 ? pick(['visit', 'stroll', 'kiosk']) : h < 20 ? pick(['park', 'park', 'cafe', 'stroll']) : pick(['cafe', 'stroll', 'home']); }
  function leave(o) { if (o.spot) { o.spot.by = null; o.spot = null; } o.p.seated = 0; }
  function go(o) { const why = routine(o); const from = o.spot, back = from?.via ? [...from.via].reverse() : o.state === 'home' ? [] : []; leave(o); let to = null; const px = G.driving ? G.pcar.x : P.x, pz = G.driving ? G.pcar.z : P.z;
    if (['park', 'cafe', 'kiosk'].includes(why) && Math.hypot(px, pz - 50) < 170) to = freeSpot(why) || freeSpot('park'); if (!to) { const l = why === 'home' ? [o.home] : near(px, pz, 95); const h = pick(l.length ? l : [o.home]); to = { x: h[0], z: h[1], via: [gate(h[0], h[1])], k: 'home', h: 0 }; }
    if (to.k !== 'home') { to.by = o; } o.spot = to; if (o.state === 'home') { o.x = o.home[0]; o.z = o.home[1]; back.push(gate(o.x, o.z)); } const s = back.at(-1) || [o.x, o.z], e = to.via?.[0] || [to.x, to.z]; o.path = [...back.map(q => [q[0], q[1], 0]), ...walkRoute(s[0], s[1], e[0], e[1]), ...(to.via || []).map(q => [q[0], q[1], 0]), [to.x, to.z, 0]]; o.state = 'walk'; o.why = why; }
  function arrive(o, s, jump) { o.spot = s; if (s.k !== 'home') s.by = o; o.path = []; o.v = 0; if (s.k === 'home') { leave(o); o.home = [s.x, s.z]; o.state = 'home'; o.wait = o.why === 'home' ? 30 + R() * 40 : 4 + R() * 12; return; } o.state = 'stay'; o.wait = 25 + R() * 50; if (jump) { o.x = s.x; o.z = s.z; o.h = s.h; o.seat = s.sit ? 1 : 0; } o.p.seated = s.sit ? 1 : 0; }
  // people you left far behind turn up again somewhere around you
  function recycle(o, px, pz) { const l = near(px, pz, 110).filter(h => Math.hypot(h[0] - px, h[1] - pz) > 30); if (!l.length) return; leave(o); o.home = pick(l); o.state = 'home'; o.wait = R() * 6; o.path = []; }
  const danger = (o, q) => { const mx = (o.x + q[0]) / 2, mz = (o.z + q[1]) / 2, t = c => { const dx = mx - c.x, dz = mz - c.z, d = Math.hypot(dx, dz), sp = Math.abs(c.v); return d < 26 && sp > .8 && (dx * Math.sin(c.h) + dz * Math.cos(c.h)) / (d || 1) > .5 && d / sp < 4.6; }; return traffic.cars.some(c => c.live && t(c)) || t(G.pcar); };
  function chat(o) { o.talk = 5.5; const fr = save.friends[o.id] = (save.friends[o.id] || 0) + 1, h = sky.hour, k = sky.over > .5 ? 'rain' : h < 6 || h > 20.5 ? 'night' : h < 11 ? 'morning' : h < 17 ? 'day' : 'evening'; beep(420 + NAMES.indexOf(o.name) * 35, .16, .05, 'triangle'); setTimeout(() => beep(520 + NAMES.indexOf(o.name) * 30, .12, .04, 'triangle'), 170); G.me.say(1); keep();
    if (o.name === MOM) { if (fr % 5 === 0) { G.say('Rania hugs you tight. moms give the best hugs'); G.feel('friend'); } else G.say(`Rania (mom): ${pick(MOMS)}`); return; }
    if (fr === 4) { G.say(`${o.name} gives you 15 coins for the café. you are friends now`); G.earn(15); return; } if (fr === 10) { G.say(`${o.name} hugs you. best friends, and 40 coins for something nice`); G.earn(40); return; } G.say(`${o.name}: ${pick(TALK[k])}`); }
  function step(o, dt, t, px, pz) {
    const far = Math.hypot(o.x - px, o.z - pz); if (far > 150 && o.state !== 'home') { v.set(o.x, 1, o.z).project(camera); if (v.z > 1 || Math.abs(v.x) > 1.1 || far > 190) recycle(o, px, pz); }
    if (o.state !== 'walk') { if ((o.wait -= dt) < 0 && !o.talk) { if (o.state === 'home' && Math.hypot(o.home[0] - px, o.home[1] - pz) > 170) recycle(o, px, pz); if (o.state === 'home' && routine(o) === 'home') o.wait = 15 + R() * 20; else go(o); } }
    let want = 0; o.walker.road = 0;
    if (o.state === 'walk') { const q = o.path[0]; if (!q) arrive(o, o.spot); else { const dx = q[0] - o.x, dz = q[1] - o.z, d = Math.hypot(dx, dz); if (d < .25) { o.path.shift(); o.off = 0; if (o.path[0]?.[2]) o.look = 1; } else {
      let hold = o.talk > 0; if (q[2]) { if (o.look && danger(o, q)) hold = true; else { o.look = 0; o.walker.road = 1; } } const hx = dx / d, hz = dz / d; let lat = 0; for (const c of [G.driving ? null : P, ...list]) { if (!c || c === o || c.state === 'home') continue; const ex = c.x - o.x, ez = c.z - o.z, f = ex * hx + ez * hz; if (f > .05 && f < 1.7 && Math.abs(ex * hz - ez * hx) < .75) lat = Math.max(lat, 1 - f / 1.7); } o.off += ((lat > 0 && d > 1.2 ? .8 : 0) - o.off) * Math.min(1, dt * 3);
      if (!hold) { want = 1.28; const a = Math.atan2(hx, hz) - o.off * .8, e = Math.atan2(Math.sin(a - o.h), Math.cos(a - o.h)); o.h += e * Math.min(1, dt * 7); if (Math.abs(e) > 1.2) want = .3; } } } }
    o.v += (want - o.v) * Math.min(1, dt * 6); o.x += Math.sin(o.h) * o.v * dt; o.z += Math.cos(o.h) * o.v * dt; const s = o.state === 'stay' ? o.spot : null; if (s) { const k = Math.min(1, dt * 5); o.x += (s.x - o.x) * k; o.z += (s.z - o.z) * k; if (!o.talk || s.sit) o.h += Math.atan2(Math.sin(s.h - o.h), Math.cos(s.h - o.h)) * k; } o.seat += ((s?.sit ? 1 : 0) - o.seat) * Math.min(1, dt * 5);
    if (o.talk > 0) { o.talk = Math.max(0, o.talk - dt); if (!s?.sit) { const a = Math.atan2(P.x - o.x, P.z - o.z); o.h += Math.atan2(Math.sin(a - o.h), Math.cos(a - o.h)) * Math.min(1, dt * 6); } }
    o.walker.x = o.x; o.walker.z = o.z; const vis = o.state !== 'home' && !G.hidTown && far < (QUAL.lite ? 34 : QUAL.low ? 48 : 80); o.p.g.visible = vis; const it = o.it; it.off = o.state === 'home' || G.driving || far > 6; it.x = o.x; it.z = o.z; if (!vis) return; const gy = groundY(o.x, o.z); o.y += (gy - o.y) * Math.min(1, dt * 10); o.p.g.position.set(o.x, o.y + o.seat * (s?.y ? s.y - .14 : 0), o.z); o.p.g.rotation.y = o.h;
    v.copy(o.p.g.position).sub(camera.position); const front = v.dot(camera.getWorldDirection(ax)) > -2; o.tick = (o.tick || 0) + dt; if (!front || far > 35 && o.tick < .045) return; o.p.update(o.tick, o.state === 'walk' && o.v > .15 ? 1 : 0, clamp(o.v / 1.28, .5, 1.2)); o.tick = 0;
    if (o.talk > 0 && o.p.B.R_UpperArm) { o.p.g.updateMatrixWorld(true); const k = Math.min(1, o.talk) * (.7 + .3 * Math.sin(t * 5)); ax.set(1, 0, 0).transformDirection(o.p.g.matrixWorld); rotW(o.p.B.R_UpperArm, ax, -.35 * k); rotW(o.p.B.R_Forearm, ax, -.9 * k); } }
  make(PEOPLE[0], 0); let n = 1; setTimeout(() => morePeople(max, m => { if (NAMES[PEOPLE.indexOf(m)] !== 'Moe' && NAMES[PEOPLE.indexOf(m)] !== 'Leka') make(m, n++); }), 2500);
  return { list, spots, chat, update(dt, t) { const px = G.driving ? G.pcar.x : P.x, pz = G.driving ? G.pcar.z : P.z; for (const o of list) step(o, dt, t, px, pz); },
    draw(g, X, Z, W) { g.fillStyle = '#ffe2a8'; for (const o of list) { if (o.state === 'home') continue; const x = X(o.x), y = Z(o.z); if (Math.hypot(x - W / 2, y - W / 2) > W / 2) continue; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } } };
}
