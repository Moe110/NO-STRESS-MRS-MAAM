// Traffic: lanes and turn splines on the street grid, working signals, a driver model that keeps its distance, and a recycled pool of cars.
import * as T from 'three';
import { scene, gfx, camera } from './gfx.js';
import { register, QUAL } from './materials.js';
import { fleet, STYLES } from './cars.js';

const R = Math.random, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), LANE = 3, STOP = 10.4, D = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // headings: +z, +x, -z, -x
const CYCLE = 26, GO = 4.9, AMBER = 1.3; // every approach gets its own green, so turning cars never meet oncoming ones
export function makeTraffic(RXs, RZs) {
  const NX = RXs.length, NZ = RZs.length, has = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ; let clock = 0;
  const light = (i, j, d) => { const t = (clock + ((i * 7 + j * 13) % 5) * 5.2) % CYCLE, s = d * CYCLE / 4; return t >= s && t < s + GO ? 2 : t >= s + GO && t < s + GO + AMBER ? 1 : 0; };
  /* ---- signals: a mast and head for each approach, at the far right corner ---- */
  const nodes = []; for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) for (let d = 0; d < 4; d++) if (has(i - D[d][0], j - D[d][1])) nodes.push([i, j, d]);
  const N = nodes.length, std = (c, o) => register(new T.MeshStandardMaterial({ color: c, roughness: .6, ...o })), pole = new T.InstancedMesh(new T.CylinderGeometry(.055, .075, 3.7, 7, 1, true), std(0x2b2f33), N), head = new T.InstancedMesh(new T.BoxGeometry(.32, .95, .22), std(0x131518), N), lens = new T.InstancedMesh(new T.CircleGeometry(.095, 10), new T.MeshBasicMaterial(), N * 3), m = new T.Matrix4(), q = new T.Quaternion(), c = new T.Color(), up = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1), p = new T.Vector3();
  nodes.forEach(([i, j, d], n) => { const [dx, dz] = D[d], rx = -dz, rz = dx, x = RXs[i] + rx * 6.7 + dx * 6.7, z = RZs[j] + rz * 6.7 + dz * 6.7, ry = Math.atan2(-dx, -dz); q.setFromAxisAngle(up, ry); pole.setMatrixAt(n, m.compose(p.set(x, 1.85, z), q, one)); head.setMatrixAt(n, m.compose(p.set(x - dx * .1, 3.9, z - dz * .1), q, one)); for (let k = 0; k < 3; k++) { lens.setMatrixAt(n * 3 + k, m.compose(p.set(x - dx * .215, 4.19 - k * .29, z - dz * .215), q, one)); lens.setColorAt(n * 3 + k, c.set(0)); } });
  pole.castShadow = true; const signals = [pole, head, lens]; scene.add(...signals); const was = new Int8Array(N).fill(-1);
  const LIT = [[7, .35, .2], [6, 3.4, .2], [.5, 6, 1.6]], OFF = [[.08, .012, .01], [.08, .05, .01], [.01, .07, .03]];
  function paintLights() { let ch = false; nodes.forEach(([i, j, d], n) => { const s = light(i, j, d); if (s === was[n]) return; was[n] = s; ch = true; for (let k = 0; k < 3; k++) lens.setColorAt(n * 3 + k, c.setRGB(...(2 - s === k ? LIT : OFF)[k])); }); if (ch) lens.instanceColor.needsUpdate = true; }

  /* ---- cars ---- */
  const MAX = QUAL.low ? 9 : 18, F = fleet(MAX), cars = [], names = Object.keys(STYLES);
  const lerpP = (a, b, t) => a + (b - a) * t;
  // straight lane from junction (i,j) heading d, then the Bezier through the next junction towards heading e
  const lane = (i, j, d) => { const [dx, dz] = D[d], ni = i + dx, nj = j + dz, ox = -dz * LANE, oz = dx * LANE, ax = RXs[i] + ox + dx * 7.5, az = RZs[j] + oz + dz * 7.5, bx = RXs[ni] + ox - dx * 7.5, bz = RZs[nj] + oz - dz * 7.5; return { ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az), ni, nj }; };
  const next = (i, j, d) => { const o = [d, d, (d + 1) % 4, (d + 3) % 4].filter(e => has(i + D[e][0], j + D[e][1])); return o[Math.floor(R() * o.length)]; };
  const bez = { x: 0, z: 0, h: 0 }; function bezier(A, dA, B, dB, t) { const k = Math.hypot(B.ax - A.bx, B.az - A.bz) * .42, x1 = A.bx + D[dA][0] * k, z1 = A.bz + D[dA][1] * k, x2 = B.ax - D[dB][0] * k, z2 = B.az - D[dB][1] * k, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c2 = 3 * u * t * t, e = t * t * t; bez.x = a * A.bx + b * x1 + c2 * x2 + e * B.ax; bez.z = a * A.bz + b * z1 + c2 * z2 + e * B.az; const g = 3 * u * u, f = 6 * u * t, h = 3 * t * t; bez.h = Math.atan2(g * (x1 - A.bx) + f * (x2 - x1) + h * (B.ax - x2), g * (z1 - A.bz) + f * (z2 - z1) + h * (B.az - z2)); }
  function dress(o) { let r = R(); o.kind = names.find(n => (r -= STYLES[n].share) < 0) || 'sedan'; const u = R(); if (o.kind === 'van') o.col.setHSL(R(), R() < .7 ? .02 : .5, R() < .7 ? .78 : .35); else if (u < .45) o.col.setHSL(.6, .04, [.03, .12, .32, .62, .85][Math.floor(R() * 5)]); else o.col.setHSL(pick(HUES) + (R() - .5) * .03, .5 + R() * .35, .16 + R() * .24); o.len = STYLES[o.kind].L; o.cruise = 8.5 + R() * 4; }
  const HUES = [0, .02, .08, .13, .33, .42, .55, .6, .63, .95], pick = a => a[Math.floor(R() * a.length)];
  function enter(o, i, j, d, s) { o.i = i; o.j = j; o.d = d; o.L = lane(i, j, d); o.s = s; o.turn = 0; o.e = next(o.L.ni, o.L.nj, d); o.N = lane(o.L.ni, o.L.nj, o.e); o.tl = Math.hypot(o.N.ax - o.L.bx, o.N.az - o.L.bz) * (o.e === d ? 1 : 1.12); }
  const free = (x, z, me, r = 13) => cars.every(o => o === me || Math.hypot(o.x - x, o.z - z) > r);
  function spawn(o, x, z, lo, hi, hidden) { for (let k = 0; k < 24; k++) { const i = Math.floor(R() * NX), j = Math.floor(R() * NZ), d = Math.floor(R() * 4); if (!has(i + D[d][0], j + D[d][1])) continue; const L = lane(i, j, d), s = R() * (L.len - 14) + 2, px = lerpP(L.ax, L.bx, s / L.len), pz = lerpP(L.az, L.bz, s / L.len), far = Math.hypot(px - x, pz - z); if (far < lo || far > hi || !free(px, pz, o)) continue; if (hidden && far < 130) { p.set(px, 1, pz).project(camera); if (p.z < 1 && Math.abs(p.x) < 1.1) continue; } dress(o); enter(o, i, j, d, s); o.x = px; o.z = pz; o.h = Math.atan2(D[d][0], D[d][1]); o.v = o.cruise * .8; o.live = true; return true; } o.live = false; return false; }
  for (let n = 0; n < MAX; n++) { const o = { id: n, col: new T.Color(), x: 1e4, z: 1e4, h: 0, v: 0, s: 0, spin: 0, steer: 0, pitch: 0, roll: 0, y: 0, sig: 0, blink: 0, brake: 0, wait: 0, live: false, off: 0 }; cars.push(o); spawn(o, 0, 40, 0, 190); }
  const walkers = []; // people on or near the road, filled by the pedestrians
  function gapAhead(o, others) { // a fat ray along the way the car is about to go
    const sx = Math.sin(o.h), sz = Math.cos(o.h), w = o.steer * .16; let g = 1e9, gv = 0; const test = (x, z, half, v, wide) => { const dx = x - o.x, dz = z - o.z, f = dx * sx + dz * sz; if (f < .5 || f > 32) return; const lat = dx * sz - dz * sx - w * f * f * .05; if (Math.abs(lat) > wide) return; const d = f - half - o.len / 2; if (d < g) { g = d; gv = v; } };
    for (const c2 of cars) if (c2 !== o && c2.live) test(c2.x, c2.z, c2.len / 2, c2.v * Math.max(0, Math.cos(c2.h - o.h)), Math.abs(Math.sin(c2.h - o.h)) > .6 ? 2.4 : 1.7); for (const c2 of walkers) if (c2.road) test(c2.x, c2.z, .4, 0, 1.7); for (const c2 of others) test(c2.x, c2.z, c2.r, 0, c2.w || 1.6); o.gv = gv; return g; }
  let near = 0; const pub = { cars, walkers, signals, light, honk: null, objects: [...signals, ...F.all],
    update(dt, x, z, player) { clock += dt; paintLights(); near = 0; for (const o of cars) { const far = Math.hypot(o.x - x, o.z - z); if (!o.live || far > 205) { spawn(o, x, z, 95, 185, true); if (!o.live) continue; }
        const L = o.L; let vmax = o.cruise, stop = 1e9; const toEnd = L.len - o.s + 7.5 - STOP;
        if (!o.turn) { if (o.e !== o.d) vmax = Math.min(vmax, 4.6 + Math.max(0, L.len - o.s) * .28); const s = light(L.ni, L.nj, o.d); if (toEnd > -1 && (s === 0 || s === 1 && toEnd > o.v * o.v / 7)) stop = toEnd; } else if (o.e !== o.d) vmax = 5;
        const g = Math.min(gapAhead(o, player), stop + .8), dv = o.v - (g === stop + .8 ? 0 : o.gv); // intelligent driver model
        const want = 2.2 + o.v * 1.25 + o.v * dv / (2 * Math.sqrt(1.8 * 3)); let a = 1.9 * (1 - (o.v / vmax) ** 4 - (g < 60 ? (Math.max(want, 0) / Math.max(g, .3)) ** 2 : 0)); a = clamp(a, -8, 1.9); if (o.off > 0) { o.off -= dt; a = -8; } o.v = Math.max(0, o.v + a * dt); o.brake = a < -.7 || o.v < .15; o.wait = o.v < .2 && g < 5 && stop > 20 ? o.wait + dt : 0; if (o.wait > 3.5) { o.wait = -6; if (far < 45) pub.honk?.(o); }
        // advance along the lane or the turn; long turns are walked by arc length
        o.s += o.v * dt; const h0 = o.h; if (!o.turn && o.s >= L.len) { o.turn = 1; o.s -= L.len; } if (o.turn && o.s >= o.tl) { const s = o.s - o.tl; enter(o, L.ni, L.nj, o.e, s); }
        if (o.turn) { bezier(o.L, o.d, o.N, o.e, clamp(o.s / o.tl, 0, 1)); o.x = bez.x; o.z = bez.z; o.h = bez.h; } else { const k = o.s / o.L.len; o.x = lerpP(o.L.ax, o.L.bx, k); o.z = lerpP(o.L.az, o.L.bz, k); o.h = Math.atan2(D[o.d][0], D[o.d][1]); }
        const dh = Math.atan2(Math.sin(o.h - h0), Math.cos(o.h - h0)); o.steer += (clamp(dh / Math.max(o.v * dt, .02) * 2.7, -.6, .6) - o.steer) * Math.min(1, dt * 10); const turnSoon = o.e !== o.d && (o.turn || L.len - o.s < 32); o.sig = turnSoon ? (o.e === (o.d + 1) % 4 ? 1 : -1) : 0; o.blink = (clock * 1.5 + o.id * .3) % 1 < .55 ? 1 : 0; o.spin += o.v * dt / STYLES[o.kind].R; o.pitch += (-a * .006 - o.pitch) * Math.min(1, dt * 6); o.roll += (clamp(o.steer * o.v * .02, -.05, .05) - o.roll) * Math.min(1, dt * 5); if (far < 40) near++; } },
    draw(x, z, k = 1) { F.begin(); for (const o of cars) { if (!o.live) continue; const dx = o.x - camera.position.x, dz = o.z - camera.position.z, d = Math.hypot(dx, dz); if (d > 190 * k) continue; camera.getWorldDirection(p); if (d > 14 && (dx * p.x + dz * p.z) / d < .1) continue; F.put(o, gfx.dark); } F.end(gfx.dark); } };
  return pub;
}
