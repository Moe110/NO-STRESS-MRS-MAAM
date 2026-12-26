// Collision for people and cars: a loose octree of boxes, a swept capsule that slides along walls, and an oriented box for the car.
// Everything here is called from a fixed 120 Hz step, so the result is the same on a slow phone and a fast desktop.
export const H = 1 / 120, STEP = .42, SLOPE = Math.tan(50 * Math.PI / 180), RADIUS = .2, TALL = 1.5;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* ---------- loose octree: a box lives in the level whose cells are at least as big as the box, found by its centre ---------- */
const MIN = 4, LEVELS = 8, id = (i, j, k) => ((i + 1024) * 256 + (j + 128)) * 2048 + (k + 1024);
export class Octree {
  constructor() { this.lv = Array.from({ length: LEVELS }, () => new Map()); this.n = 0; this.top = 0; }
  add(b) { let l = 0, s = MIN; const w = Math.max(b.x2 - b.x1, b.y2 - b.y1, b.z2 - b.z1); while (s < w && l < LEVELS - 1) { s *= 2; l++; } const k = id(Math.floor((b.x1 + b.x2) / 2 / s), Math.floor((b.y1 + b.y2) / 2 / s), Math.floor((b.z1 + b.z2) / 2 / s)), m = this.lv[l]; let c = m.get(k); if (!c) m.set(k, c = []); c.push(b); b.cell = c; this.n++; this.top = Math.max(this.top, l); return b; }
  remove(b) { const c = b.cell; if (!c) return; const i = c.indexOf(b); if (i >= 0) { c[i] = c[c.length - 1]; c.pop(); this.n--; } b.cell = null; }
  // calls f for every box that touches the given bounds; stops and returns true as soon as f does
  some(x1, y1, z1, x2, y2, z2, f) { for (let l = 0, s = MIN; l <= this.top; l++, s *= 2) { const m = this.lv[l]; if (!m.size) continue; const h = s / 2, i1 = Math.floor((x2 + h) / s), j1 = Math.floor((y2 + h) / s), k1 = Math.floor((z2 + h) / s); for (let i = Math.floor((x1 - h) / s); i <= i1; i++) for (let j = Math.floor((y1 - h) / s); j <= j1; j++) for (let k = Math.floor((z1 - h) / s); k <= k1; k++) { const c = m.get(id(i, j, k)); if (c) for (const b of c) if (b.x1 <= x2 && b.x2 >= x1 && b.y1 <= y2 && b.y2 >= y1 && b.z1 <= z2 && b.z2 >= z1 && f(b)) return true; } } return false; }
}

/* ---------- the world: edge(x, z, y) says where feet cannot stand at all (map limits, drops, open water, steps that are too high) ---------- */
export function makeWorld(edge, ground) {
  const tree = new Octree(), hit = { t: 1, nx: 0, nz: 0 }, w = { tree };
  // c = the padded box as the builders write it, trim = how much of it is padding, m = the margin used by point tests
  w.add = (c, trim, m, y1, y2) => { let x1 = c.x1 + trim, x2 = c.x2 - trim, z1 = c.z1 + trim, z2 = c.z2 - trim; if (x2 - x1 < .04) { x1 = (c.x1 + c.x2) / 2 - .02; x2 = x1 + .04; } if (z2 - z1 < .04) { z1 = (c.z1 + c.z2) / 2 - .02; z2 = z1 + .04; } return c.box = tree.add({ x1, x2, z1, z2, y1: y1 ?? c.y0, y2: y2 ?? c.y1, m }); };
  w.remove = c => { if (c.box) tree.remove(c.box); c.box = null; };
  // point test with a square margin, for pets, path-finding and placing things
  w.point = (x, z, pad, y) => { const p = pad + .25; return tree.some(x - p, y + .3, z - p, x + p, y + TALL, z + p, b => { const q = pad + b.m; return x > b.x1 - q && x < b.x2 + q && z > b.z1 - q && z < b.z2 + q; }); };
  // does an upright capsule fit here?
  w.fits = (x, z, y, r = RADIUS) => !edge(x, z, y) && !tree.some(x - r, y + .3, z - r, x + r, y + TALL, z + r, b => { const dx = x - clamp(x, b.x1, b.x2), dz = z - clamp(z, b.z1, b.z2); return dx * dx + dz * dz < r * r - 1e-6; });
  // earliest contact of a moving circle with a box whose corners are rounded by the radius
  function sweep(b, x, z, dx, dz, r) {
    let t0 = -1e9, t1 = 1e9, nx = 0, nz = 0; const ax = b.x1 - r, bx = b.x2 + r, az = b.z1 - r, bz = b.z2 + r;
    if (Math.abs(dx) < 1e-9) { if (x <= ax || x >= bx) return; } else { const a = (ax - x) / dx, c = (bx - x) / dx, n = Math.min(a, c); t1 = Math.max(a, c); if (n > t0) { t0 = n; nx = -Math.sign(dx); nz = 0; } }
    if (Math.abs(dz) < 1e-9) { if (z <= az || z >= bz) return; } else { const a = (az - z) / dz, c = (bz - z) / dz, n = Math.min(a, c); t1 = Math.min(t1, Math.max(a, c)); if (n > t0) { t0 = n; nx = 0; nz = -Math.sign(dz); } }
    if (t0 > t1 || t1 < 0 || t0 >= hit.t) return;
    const hx = x + dx * Math.max(t0, 0), hz = z + dz * Math.max(t0, 0), cx = hx < b.x1 ? b.x1 : hx > b.x2 ? b.x2 : null, cz = hz < b.z1 ? b.z1 : hz > b.z2 ? b.z2 : null;
    if (cx !== null && cz !== null) { const ex = x - cx, ez = z - cz, A = dx * dx + dz * dz, B = ex * dx + ez * dz, C = ex * ex + ez * ez - r * r, D = B * B - A * C; if (D < 0 || B >= 0) return; t0 = (-B - Math.sqrt(D)) / A; if (t0 >= hit.t) return; nx = (ex + dx * t0) / r; nz = (ez + dz * t0) / r; }
    if (t0 < -.001 || nx * dx + nz * dz >= 0) return; hit.t = Math.max(0, t0); hit.nx = nx; hit.nz = nz;
  }
  // if something ended up around her (a parked car, a chair), ease her out by the shortest way
  w.free = (p, r = RADIUS) => { let px = 0, pz = 0; tree.some(p.x - r, p.y + .3, p.z - r, p.x + r, p.y + TALL, p.z + r, b => { const cx = clamp(p.x, b.x1, b.x2), cz = clamp(p.z, b.z1, b.z2), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d >= r) return false; if (d > 1e-5) { px += dx / d * (r - d); pz += dz / d * (r - d); } else { const l = [[b.x1 - r - p.x, 1], [b.x2 + r - p.x, 1], [b.z1 - r - p.z, 0], [b.z2 + r - p.z, 0]].sort((a, q) => Math.abs(a[0]) - Math.abs(q[0]))[0]; if (l[1]) px += l[0]; else pz += l[0]; } return false; });
    const d = Math.hypot(px, pz); if (d < 1e-4) return false; const k = Math.min(1, .05 / d); if (!edge(p.x + px * k, p.z + pz * k, p.y)) { p.x += px * k; p.z += pz * k; } return true; };
  // she can never be stranded: if the place under her is one where feet cannot stand (one shoe on a stair, the middle past its edge), slide to the nearest good one
  w.rescue = (p, r = RADIUS) => { if (!edge(p.x, p.z, p.y)) return false; for (let R = .06; R < 1.6; R *= 1.35) for (let i = 0; i < 16; i++) { const a = i * .3927, x = p.x + Math.sin(a) * R, z = p.z + Math.cos(a) * R, y = ground(x, z, p.y); if (!Number.isFinite(y) || Math.abs(y - p.y) > 1 || !w.fits(x, z, y, r)) continue; const k = Math.min(1, .03 / R); p.x += (x - p.x) * k; p.z += (z - p.z) * k; if (k === 1) p.y = y > p.y ? y : p.y; return true; } return false; };
  // move by dx, dz: no matter how long the step is, nothing is skipped, and she slides along whatever she touches
  w.move = (p, dx, dz, r = RADIUS) => {
    const x0 = p.x, z0 = p.z; for (let i = 0; i < 4; i++) { const L = Math.hypot(dx, dz); if (L < 1e-5) break; hit.t = 1; hit.nx = hit.nz = 0;
      tree.some(Math.min(p.x, p.x + dx) - r, p.y + .3, Math.min(p.z, p.z + dz) - r, Math.max(p.x, p.x + dx) + r, p.y + TALL, Math.max(p.z, p.z + dz) + r, b => { sweep(b, p.x, p.z, dx, dz, r); return false; });
      const k = Math.max(0, hit.t - (hit.t < 1 ? .002 / L : 0)), n = Math.max(1, Math.ceil(L * k / .1)); let sx = dx * k / n, sz = dz * k / n; // edges are looked up every 10 cm
      for (let q = 0; q < n; q++) { const nx = p.x + sx, nz = p.z + sz; if (!edge(nx, nz, p.y) && !steep(p, nx, nz)) { p.x = nx; p.z = nz; } else if (!edge(nx, p.z, p.y) && !steep(p, nx, p.z)) p.x = nx; else if (!edge(p.x, nz, p.y) && !steep(p, p.x, nz)) p.z = nz; else break; }
      if (hit.t >= 1) break; const rest = 1 - hit.t, d = (dx * hit.nx + dz * hit.nz) * rest; dx = dx * rest - hit.nx * d; dz = dz * rest - hit.nz * d; }
    return Math.hypot(p.x - x0, p.z - z0); };
  // stairs and curbs are small steps and pass; a long climb steeper than 50 degrees does not
  function steep(p, x, z) { const dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz); if (l < 1e-6) return false; const g = ground(x, z, p.y), f = ground(x + dx / l * .5, z + dz / l * .5, p.y + .3); return g - p.y > STEP || f - p.y > STEP + .1 && f - g > SLOPE * .5 && g > p.y - .1 && f - p.y < 2; }
  // the car: an oriented box against the same boxes, pushed out along the axis of least overlap. Returns the contact or null
  const con = { nx: 0, nz: 0, d: 0, x: 0, z: 0 };
  w.car = (x, z, h, hw, hl, y) => { const s = Math.sin(h), c = Math.cos(h), ex = Math.abs(c) * hw + Math.abs(s) * hl, ez = Math.abs(s) * hw + Math.abs(c) * hl; con.d = 0; tree.some(x - ex, y + .28, z - ez, x + ex, y + 1.3, z + ez, b => { if (b.ghost) return false; const bx = (b.x1 + b.x2) / 2, bz = (b.z1 + b.z2) / 2, hx = (b.x2 - b.x1) / 2, hz = (b.z2 - b.z1) / 2, dx = x - bx, dz = z - bz; let best = 1e9, nx = 0, nz = 0; for (const [ax, az, R] of [[1, 0, ex + hx], [0, 1, ez + hz], [s, c, hl + Math.abs(s) * hx + Math.abs(c) * hz], [c, -s, hw + Math.abs(c) * hx + Math.abs(s) * hz]]) { const q = dx * ax + dz * az, o = R - Math.abs(q); if (o <= 0) return false; if (o < best) { best = o; const g = q < 0 ? -1 : 1; nx = ax * g; nz = az * g; } } if (best > con.d) { con.d = best; con.nx = nx; con.nz = nz; con.x = clamp(x, b.x1, b.x2); con.z = clamp(z, b.z1, b.z2); } return false; }); return con.d ? con : null; };
  return w;
}
