// Player car physics: four suspension rays, load-dependent tyres with a friction circle, Ackermann steering, speed-sensitive lock.
// Runs at a fixed 120 Hz whatever the frame rate, then hands the pose to the renderer.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), G = 9.81, H = 1 / 120;
const M = 1380, IZ = 2100, IP = 1900, IR = 560, HCG = .46, K = 40000, DAMP = 3600, REST = M * G / 4 / K, WB = 2.98, TR = 1.76, RAD = .41;
const GEAR = [3.1, 2.05, 1.48, 1.12, .9, .74], FINAL = 3.9, IDLE = 850, RED = 7200;
export const WHEELS = [[TR / 2, 1.5], [-TR / 2, 1.5], [TR / 2, -1.48], [-TR / 2, -1.48]];
export function vehicle(ground, solid) {
  const s = { x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, vy: 0, pitch: 0, roll: 0, yv: 0, pv: 0, rv: 0, v: 0, steer: 0, wheel: [0, 0], comp: [REST, REST, REST, REST], load: [0, 0, 0, 0], spin: [0, 0, 0, 0], slip: 0, rpm: IDLE, gear: 1, throttle: 0, brake: 0, air: 0, hit: 0, gLong: 0, gLat: 0 }; let acc = 0, shift = 0, lastV = 0, lastL = 0;
  const probe = (x, z) => solid(x, z);
  const around = [[.9, 2.4], [-.9, 2.4], [.9, -2.35], [-.9, -2.35], [0, 2.55], [0, -2.5], [1.02, .6], [-1.02, .6], [1.02, -.8], [-1.02, -.8]];
  const touches = (x, z, h) => { const fx = Math.sin(h), fz = Math.cos(h); let n = 0, ax = 0, az = 0; for (const [a, b] of around) { const px = fx * b + fz * a, pz = fz * b - fx * a; if (probe(x + px, z + pz)) { n++; ax += px; az += pz; } } return n ? [ax / n, az / n] : null; };
  function step(i) {
    const fx = Math.sin(s.h), fz = Math.cos(s.h), lx = fz, lz = -fx, vf = s.vx * fx + s.vz * fz, vl = s.vx * lx + s.vz * lz, sp = Math.abs(vf);
    // speed-sensitive lock: full at walking pace, never more than the tyres can use
    const lock = Math.min(.62, Math.atan(13.5 * WB / Math.max(sp * sp, 1))), rate = (i.steer * s.steer < 0 || !i.steer ? 3.4 : 2.1) * (1 - Math.min(sp, 30) / 60); s.steer += clamp(i.steer * lock - s.steer, -rate * H, rate * H);
    const t = Math.tan(s.steer), inv = t / WB; s.wheel[0] = Math.atan(WB * inv / (1 - inv * TR / 2)); s.wheel[1] = Math.atan(WB * inv / (1 + inv * TR / 2)); // Ackermann: the inner wheel turns tighter
    // pedals: pressing back while rolling forward brakes, then selects reverse
    let drive = 0, brake = 0; const want = i.go; if (want > 0) { if (vf < -.6) brake = want; else drive = want; } else if (want < 0) { if (vf > .6) brake = -want; else drive = want; } s.throttle += (Math.abs(drive) - s.throttle) * H * 9; s.brake = brake;
    if (drive < 0) s.gear = -1; else if (s.gear < 1) s.gear = 1; const gr = s.gear < 0 ? 3.2 : GEAR[s.gear - 1], wr = sp / RAD * 9.549 * gr * FINAL, rpmT = Math.max(IDLE + s.throttle * 1400 * clamp(1 - sp / 6, 0, 1), wr); s.rpm += (Math.min(rpmT, RED) - s.rpm) * H * 11; shift -= H; if (shift < 0 && s.gear > 0) { if (s.rpm > 6300 && s.gear < 6) { s.gear++; shift = .45; } else if (wr < 2500 && s.gear > 1) { s.gear--; shift = .3; } }
    const power = shift > .3 ? .25 : 1; let F = drive * Math.min(8600, 172000 / Math.max(sp, 5)) * power; if (vf > 36 && drive > 0) F = 0; if (vf < -9 && drive < 0) F = 0;
    let sumF = 0, tp = 0, tr = 0, bf = 0, bl = 0, ty = 0, slide = 0, onG = 0;
    for (let w = 0; w < 4; w++) { const [wx, wz] = WHEELS[w], px = s.x + fx * wz + lx * wx, pz = s.z + fz * wz + lz * wx, gy = ground(px, pz), yc = s.y + wz * Math.sin(s.pitch) + wx * Math.sin(s.roll), yv = s.vy + wz * s.pv + wx * s.rv, c = REST + gy - yc; let N = c > 0 ? K * c - DAMP * yv : 0; N = clamp(N, 0, 15000); s.comp[w] += (clamp(c, -.12, .24) - s.comp[w]) * .5; s.load[w] = N; sumF += N; tp += N * wz; tr += N * wx; if (N > 0) onG++;
      const d = w < 2 ? s.wheel[w] : 0, cd = Math.cos(d), sd = Math.sin(d), pf = vf - s.yv * wx, pl = vl + s.yv * wz, u = pf * cd + pl * sd, l = pl * cd - pf * sd, rear = w > 1;
      let long = rear ? F / 2 : 0; const hb = rear && i.hand ? 1 : 0, bk = brake * (rear ? 2600 : 4200) + hb * 5200 + (drive ? 0 : 130); long -= Math.sign(u) * Math.min(bk, Math.abs(u) * M / 4 / H * .5);
      let lat = -l * M / 4 / H * .3; const mu = (rear ? 1.32 : 1.24) * (hb ? .62 : 1) * (i.grip ?? 1) * (1 - Math.max(0, N - 5200) / 60000), max = mu * N, f = Math.hypot(long, lat); if (f > max) { const k = max / (f || 1); slide = Math.max(slide, Math.min(1, Math.hypot(l, hb ? u * .3 : 0) / 3.2)); long *= k; lat *= k; }
      const a = long * cd - lat * sd, b = long * sd + lat * cd; bf += a; bl += b; ty += b * wz - a * wx; s.spin[w] += (hb && sp > 1 ? 0 : u) / RAD * H; }
    s.slip += (slide * (sp > 2 ? 1 : 0) - s.slip) * H * 14; s.air = onG ? 0 : s.air + H; bf -= Math.sign(vf) * (.55 * vf * vf + 90 * Math.min(1, sp));
    const af = bf / M, al = bl / M; s.gLong += (af / G - s.gLong) * H * 10; s.gLat += (al / G - s.gLat) * H * 10; s.vx += (fx * af + lx * al) * H; s.vz += (fz * af + lz * al) * H; s.yv += ty / IZ * H; s.yv *= 1 - .6 * H;
    // body: springs hold it up, acceleration and cornering move the weight about
    s.vy += (sumF / M - G) * H; s.pv += (tp + M * af * HCG * 1.1) / IP * H; s.rv += (tr + M * al * HCG * 1.25) / IR * H - s.roll * 26 * H; s.pv *= 1 - 3 * H; s.rv *= 1 - 3 * H; s.y += s.vy * H; s.pitch = clamp(s.pitch + s.pv * H, -.3, .3); s.roll = clamp(s.roll + s.rv * H, -.3, .3);
    if (!want && !i.hand && sp < .3 && Math.abs(vl) < .3) { s.vx *= .9; s.vz *= .9; s.yv *= .9; }
    // simplified collision: eight points around the body against boxes, solved per axis
    const nx = s.x + s.vx * H, nz = s.z + s.vz * H, nh = s.h + s.yv * H, c = touches(nx, nz, nh); if (!c || touches(s.x, s.z, s.h)) { s.x = nx; s.z = nz; s.h = nh; if (c) { s.x -= c[0] * .02; s.z -= c[1] * .02; s.vx *= .98; s.vz *= .98; } } else { const hit = Math.hypot(s.vx, s.vz); if (hit > 1.2) s.hit = Math.max(s.hit, hit); if (!touches(nx, s.z, s.h)) { s.x = nx; s.vz *= -.22; s.vx *= .985; } else if (!touches(s.x, nz, s.h)) { s.z = nz; s.vx *= -.22; s.vz *= .985; } else { s.vx *= -.25; s.vz *= -.25; } s.yv *= .5; if (!touches(s.x, s.z, nh)) s.h = nh; }
    s.v = s.vx * Math.sin(s.h) + s.vz * Math.cos(s.h);
  }
  s.update = (dt, input) => { acc = Math.min(acc + dt, .1); while (acc >= H) { acc -= H; step(input); } };
  s.place = (x, z, h) => { Object.assign(s, { x, z, h, vx: 0, vz: 0, vy: 0, y: ground(x, z), pitch: 0, roll: 0, yv: 0, pv: 0, rv: 0, v: 0, steer: 0 }); };
  s.bump = (dx, dz, k) => { s.vx += dx * k; s.vz += dz * k; };
  s.radius = RAD; s.rest = REST; s.topOut = () => { lastV = lastL = 0; }; return s;
}
