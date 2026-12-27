// Player car physics: four spring-damper suspension rays, a low centre of mass, load-dependent tyres with a friction circle, Ackermann steering, speed-sensitive lock.
// Runs at a fixed 120 Hz whatever the frame rate, then hands the pose to the renderer.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), G = 9.81, H = 1 / 120;
const M0 = 1380, K0 = 40000, REST = M0 * G / 4 / K0;
const GEAR = [3.1, 2.05, 1.48, 1.12, .9, .74], FINAL = 3.1, IDLE = 850, RED = 7200;
// world.car = the car's box against the town, edge(x, z) = where it cannot drive
export function vehicle(ground, world, edge) {
  const s = { x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, vy: 0, pitch: 0, roll: 0, yv: 0, pv: 0, rv: 0, v: 0, steer: 0, wheel: [0, 0], comp: [REST, REST, REST, REST], load: [0, 0, 0, 0], spin: [0, 0, 0, 0], slip: 0, rpm: IDLE, gear: 1, throttle: 0, brake: 0, air: 0, hit: 0, gLong: 0, gLat: 0, rem: 0 }; let acc = 0, shift = 0, lastV = 0, lastL = 0; const was = [null, null, null, null], rise = [0, 0, 0, 0]; // how fast the road climbs under each wheel
  // every car has its own numbers: mass, power (W), pull (N), top speed (m/s), wheelbase, track, wheel radius, half width and length, height of the centre of mass
  let M, IZ, IP, IR, HCG, K, DAMP, WB, TR, RAD, PW, PULL, TOP, CW, CL, m1, WHEELS, corners;
  s.setup = ({ m = M0, pw = 172000, pull = 8600, top = 36, wb = 2.44, tr = 1.5, rad = .327, cw = .94, cl = 2.18, hcg = .36, tone = 1 } = {}) => { m1 = m / M0; const q = (wb / 2.44) ** 2; M = m; IZ = 1750 * m1 * q; IP = 1900 * m1 * q; IR = 560 * m1 * (tr / 1.5) ** 2; K = K0 * m1; DAMP = 3600 * m1; HCG = hcg; WB = wb; TR = tr; RAD = rad; PW = pw; PULL = pull; TOP = s.top = top; CW = cw; CL = cl; s.tone = tone; WHEELS = [[TR / 2, WB / 2], [-TR / 2, WB / 2], [TR / 2, -WB / 2], [-TR / 2, -WB / 2]]; corners = [[CW, CL], [-CW, CL], [CW, -CL], [-CW, -CL]]; };
  s.setup();
  // contacts push the body out, take away the speed into the wall, scrape off a little along it and turn the car
  const out = { nx: 0, nz: 0, d: 0, x: 0, z: 0 };
  const rim = () => { const fx = Math.sin(s.h), fz = Math.cos(s.h); let n = 0, ax = 0, az = 0; for (const [a, b] of corners) { const px = fx * b + fz * a, pz = fz * b - fx * a; if (edge(s.x + px, s.z + pz)) { n++; ax += px; az += pz; } } if (!n) return null; const l = Math.hypot(ax, az); if (l < .01) return null; out.nx = -ax / l; out.nz = -az / l; out.d = .04; out.x = s.x + ax / n; out.z = s.z + az / n; return out; };
  function touch(c) { s.x += c.nx * Math.min(c.d, .3); s.z += c.nz * Math.min(c.d, .3); const vn = s.vx * c.nx + s.vz * c.nz; if (vn >= 0) return; s.hit = Math.max(s.hit, -vn); const j = -vn * 1.18; s.vx += c.nx * j; s.vz += c.nz * j; const tx = -c.nz, tz = c.nx, vt = s.vx * tx + s.vz * tz, f = Math.min(Math.abs(vt), j * .12) * Math.sign(vt); s.vx -= tx * f; s.vz -= tz * f; const rx = c.x - s.x, rz = c.z - s.z; s.yv = clamp(s.yv * .7 + clamp((rz * c.nx - rx * c.nz) * j * .09, -1.2, 1.2), -2.4, 2.4); }
  function step(i) {
    const fx = Math.sin(s.h), fz = Math.cos(s.h), lx = fz, lz = -fx, vf = s.vx * fx + s.vz * fz, vl = s.vx * lx + s.vz * lz, sp = Math.abs(vf);
    // speed-sensitive lock: full at walking pace, never more than the tyres can use
    const lock = Math.min(.62, Math.atan(13.5 * WB / Math.max(sp * sp, 1))), rate = (i.steer * s.steer < 0 || !i.steer ? 3.4 : 2.1) * (1 - Math.min(sp, 30) / 60); s.steer += clamp(i.steer * lock - s.steer, -rate * H, rate * H);
    const t = Math.tan(s.steer), inv = t / WB; s.wheel[0] = Math.atan(WB * inv / (1 - inv * TR / 2)); s.wheel[1] = Math.atan(WB * inv / (1 + inv * TR / 2)); // Ackermann: the inner wheel turns tighter
    // pedals: pressing back while rolling forward brakes, then selects reverse
    let drive = 0, brake = 0; const want = i.go; if (want > 0) { if (vf < -.6) brake = want; else drive = want; } else if (want < 0) { if (vf > .6) brake = -want; else drive = want; } s.throttle += (Math.abs(drive) - s.throttle) * H * 9; s.brake = brake;
    if (drive < 0) s.gear = -1; else if (s.gear < 1) s.gear = 1; const gr = s.gear < 0 ? 3.2 : GEAR[s.gear - 1], wr = sp / RAD * 9.549 * gr * FINAL, rpmT = Math.max(IDLE + s.throttle * 1400 * clamp(1 - sp / 6, 0, 1), wr); s.rpm += (Math.min(rpmT, RED) - s.rpm) * H * 11; shift -= H; if (shift < 0 && s.gear > 0) { if (s.rpm > 6300 && s.gear < 6) { s.gear++; shift = .45; } else if (wr < 2500 && s.gear > 1) { s.gear--; shift = .3; } }
    const power = shift > .3 ? .25 : 1; let F = drive * Math.min(PULL, PW / Math.max(sp, 5)) * power; if (vf > TOP && drive > 0) F = 0; if (vf < -9 && drive < 0) F = 0;
    let sumF = 0, tp = 0, tr = 0, bf = 0, bl = 0, ty = 0, slide = 0, onG = 0;
    for (let w = 0; w < 4; w++) { const [wx, wz] = WHEELS[w], px = s.x + fx * wz + lx * wx, pz = s.z + fz * wz + lz * wx, gy = ground(px, pz), yc = s.y + wz * Math.sin(s.pitch) + wx * Math.sin(s.roll), yv = s.vy + wz * s.pv + wx * s.rv, c = REST + gy - yc; rise[w] += (clamp((gy - (was[w] ?? gy)) / H, -4, 4) - rise[w]) * .25; was[w] = gy; let N = c > 0 ? K * c - DAMP * (yv - rise[w]) : 0; N = clamp(N, 0, 15000 * m1); s.comp[w] += (clamp(c, -.12, .24) - s.comp[w]) * .5; s.load[w] = N; sumF += N; tp += N * wz; tr += N * wx; if (N > 0) onG++;
      const d = w < 2 ? s.wheel[w] : 0, cd = Math.cos(d), sd = Math.sin(d), pf = vf - s.yv * wx, pl = vl + s.yv * wz, u = pf * cd + pl * sd, l = pl * cd - pf * sd, rear = w > 1;
      let long = rear ? F / 2 : 0; const hb = rear && i.hand ? 1 : 0, bk = (brake * (rear ? 2600 : 4200) + hb * 5200 + (drive ? 0 : 130)) * m1; long -= Math.sign(u) * Math.min(bk, Math.abs(u) * M / 4 / H * .5);
      let lat = -l * M / 4 / H * .3; const mu = (rear ? 1.32 : 1.24) * (hb ? .62 : 1) * (i.grip ?? 1) * (1 - Math.max(0, N / m1 - 5200) / 60000), max = mu * N, f = Math.hypot(long, lat); if (f > max) { const k = max / (f || 1); slide = Math.max(slide, Math.min(1, Math.hypot(l, hb ? u * .3 : 0) / 3.2)); long *= k; lat *= k; }
      const a = long * cd - lat * sd, b = long * sd + lat * cd; bf += a; bl += b; ty += b * wz - a * wx; s.spin[w] += (hb && sp > 1 ? 0 : u) / RAD * H; }
    s.slip += (slide * (sp > 2 ? 1 : 0) - s.slip) * H * 14; s.air = onG ? 0 : s.air + H; bf -= Math.sign(vf) * (.55 * vf * vf + 90 * Math.min(1, sp));
    const af = bf / M, al = bl / M; s.gLong += (af / G - s.gLong) * H * 10; s.gLat += (al / G - s.gLat) * H * 10; s.vx += (fx * af + lx * al) * H; s.vz += (fz * af + lz * al) * H; s.yv += ty / IZ * H; s.yv *= 1 - .6 * H;
    // body: springs hold it up, acceleration and cornering move the weight about
    s.vy += (sumF / M - G) * H; s.pv += (tp + M * af * HCG * 1.1) / IP * H; s.rv += (tr + M * al * HCG * 1.25) / IR * H - s.roll * 26 * H; s.pv *= 1 - 3 * H; s.rv *= 1 - 3 * H; s.y += s.vy * H; s.pitch = clamp(s.pitch + s.pv * H, -.3, .3); s.roll = clamp(s.roll + s.rv * H, -.3, .3);
    if (!want && !i.hand && sp < .3 && Math.abs(vl) < .3) { s.vx *= .9; s.vz *= .9; s.yv *= .9; }
    // continuous collision: at speed the step is cut so the car never moves more than 12 cm between two tests
    const n = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vz) * H / .12)), q = H / n; for (let k = 0; k < n; k++) { s.x += s.vx * q; s.z += s.vz * q; s.h += s.yv * q; for (let r = 0; r < 3; r++) { const c = world.car(s.x, s.z, s.h, CW, CL, s.y); if (!c) break; touch(c); } const e = rim(); if (e) touch(e); }
    s.v = s.vx * Math.sin(s.h) + s.vz * Math.cos(s.h);
  }
  s.update = (dt, input) => { acc = Math.min(acc + dt, .1); while (acc >= H) { acc -= H; step(input); } s.rem = acc; };
  s.place = (x, z, h) => { was.fill(null); rise.fill(0); Object.assign(s, { x, z, h, vx: 0, vz: 0, vy: 0, y: ground(x, z), pitch: 0, roll: 0, yv: 0, pv: 0, rv: 0, v: 0, steer: 0 }); };
  s.bump = (dx, dz, k) => { s.vx += dx * k; s.vz += dz * k; };
  s.rest = REST; s.topOut = () => { lastV = lastL = 0; }; return s;
}
