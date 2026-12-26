// Path-finding: an A* grid for each floor of the mansion and the front garden, and an A* graph of pavements and crossings for the town.
import { inPool } from './pool.js';
import { RXs, RZs } from './city.js';

// a tiny binary heap ordered by score
class Heap { constructor(f) { this.f = f; this.a = []; } push(n) { const a = this.a, f = this.f; let i = a.push(n) - 1; while (i) { const p = i - 1 >> 1; if (f[a[p]] <= f[n]) break; a[i] = a[p]; i = p; } a[i] = n; } pop() { const a = this.a, f = this.f, r = a[0], n = a.pop(); if (a.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= a.length) break; if (c + 1 < a.length && f[a[c + 1]] < f[a[c]]) c++; if (f[a[c]] >= f[n]) break; a[i] = a[c]; i = c; } a[i] = n; } return r; } }

const C = .3;
export function houseNav(blocked, lvl) { // 0 front garden, 1 main floor with its terrace, 2 upper floor
  const X0 = lvl > 1 ? -23 : -46, Z0 = lvl ? -13.3 : 13.6, NX = Math.ceil((lvl > 1 ? 46 : 92) / C), NZ = Math.ceil((lvl ? 27.6 : 9.6) / C), N = NX * NZ;
  let grid = null; const g = new Float32Array(N), f = new Float32Array(N), from = new Int32Array(N), seen = new Uint32Array(N); let run = 0;
  const build = () => { grid = new Uint8Array(N); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + (i + .5) * C, z = Z0 + (j + .5) * C; if (blocked(x, z, .04) || lvl === 1 && (inPool(x, z) || inPool(x + .3, z) || inPool(x - .3, z) || inPool(x, z + .3) || inPool(x, z - .3))) grid[j * NX + i] = 1; } };
  const cell = (x, z) => Math.min(NX - 1, Math.max(0, Math.floor((x - X0) / C))) + NX * Math.min(NZ - 1, Math.max(0, Math.floor((z - Z0) / C)));
  const free = k => { if (!grid[k]) return k; const x = k % NX, z = k / NX | 0; let best = -1, bd = 1e9; for (let r = 1; r < 9; r++) { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const i = x + a, j = z + b; if (i < 0 || j < 0 || i >= NX || j >= NZ || grid[j * NX + i]) continue; const d = a * a + b * b; if (d < bd) { bd = d; best = j * NX + i; } } if (best >= 0) return best; } return -1; };
  const see = (ax, az, bx, bz) => { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (C * .5)); for (let i = 1; i < n; i++) if (grid[cell(ax + (bx - ax) * i / n, az + (bz - az) * i / n)]) return false; return true; };
  return { dirty() { grid = null; },
    path(ax, az, bx, bz) { // -> way points in world space, or null
      if (!grid) build(); const s = free(cell(ax, az)), t = free(cell(bx, bz)); if (s < 0 || t < 0) return null; run++; const tx = t % NX, tz = t / NX | 0, open = new Heap(f); g[s] = 0; f[s] = 0; from[s] = -1; seen[s] = run; open.push(s); let ok = false;
      while (open.a.length) { const k = open.pop(); if (k === t) { ok = true; break; } const x = k % NX, z = k / NX | 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const i = x + a, j = z + b, q = j * NX + i; if (i < 0 || j < 0 || i >= NX || j >= NZ || grid[q] || a && b && (grid[z * NX + i] || grid[j * NX + x])) continue; const c = g[k] + (a && b ? 1.414 : 1); if (seen[q] === run && c >= g[q]) continue; seen[q] = run; g[q] = c; f[q] = c + Math.hypot(i - tx, j - tz); from[q] = k; open.push(q); } }
      if (!ok) return null; const p = []; for (let k = t; k >= 0; k = from[k]) p.unshift([X0 + (k % NX + .5) * C, Z0 + ((k / NX | 0) + .5) * C]);
      const out = [p[0]]; let i = 0; while (i < p.length - 1) { let j = p.length - 1; while (j > i + 1 && !see(p[i][0], p[i][1], p[j][0], p[j][1])) j--; out.push(p[j]); i = j; } return out; } };
}

/* ---- pavements: four corners per block, ring edges and crossings ---- */
const W = 7.6, nodes = [], links = [], at = {}, node = (x, z) => { const k = x + ',' + z; if (at[k] === undefined) { at[k] = nodes.push([x, z]) - 1; links.push([]); } return at[k]; }, link = (a, b, road) => { const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); links[a].push([b, d, road]); links[b].push([a, d, road]); };
const NI = RXs.length - 1, NJ = RZs.length - 1, lo = i => RXs[i] + W, hi = i => RXs[i + 1] - W, ze = j => (j < 0 ? RZs[0] - 6.4 : RZs[j + 1] - W), zs = j => RZs[j] + W;
for (let i = 0; i < NI; i++) for (let j = -1; j < NJ; j++) { const b = [node(lo(i), ze(j)), node(hi(i), ze(j))]; link(b[0], b[1]); if (j >= 0) { const a = [node(lo(i), zs(j)), node(hi(i), zs(j))]; link(a[0], a[1]); link(a[0], b[0]); link(a[1], b[1]); } }
for (let i = 0; i < NI; i++) for (let j = -1; j < NJ; j++) { if (i < NI - 1) { link(node(hi(i), ze(j)), node(lo(i + 1), ze(j)), 1); if (j >= 0) link(node(hi(i), zs(j)), node(lo(i + 1), zs(j)), 1); } if (j < NJ - 1) { link(node(lo(i), ze(j)), node(lo(i), zs(j + 1)), 1); link(node(hi(i), ze(j)), node(hi(i), zs(j + 1)), 1); } }
// the closest point on a pavement and the two corners beside it
export function kerb(x, z) { const i = Math.max(0, Math.min(NI - 1, Math.floor((x - RXs[0]) / (RXs[1] - RXs[0])))); if (z < RZs[0]) { const q = Math.max(lo(i), Math.min(hi(i), x)); return { x: q, z: ze(-1), a: node(lo(i), ze(-1)), b: node(hi(i), ze(-1)) }; }
  const j = Math.max(0, Math.min(NJ - 1, Math.floor((z - RZs[0]) / (RZs[1] - RZs[0])))), cx = Math.max(lo(i), Math.min(hi(i), x)), cz = Math.max(zs(j), Math.min(ze(j), z)), d = [[Math.abs(z - zs(j)), cx, zs(j), 0], [Math.abs(z - ze(j)), cx, ze(j), 1], [Math.abs(x - lo(i)), lo(i), cz, 2], [Math.abs(x - hi(i)), hi(i), cz, 3]].sort((p, q) => p[0] - q[0])[0], n = [[lo(i), zs(j), hi(i), zs(j)], [lo(i), ze(j), hi(i), ze(j)], [lo(i), zs(j), lo(i), ze(j)], [hi(i), zs(j), hi(i), ze(j)]][d[3]]; return { x: d[1], z: d[2], a: node(n[0], n[1]), b: node(n[2], n[3]) }; }
// where a front garden meets its pavement (houses face north or south)
export const gate = (x, z) => { const j = Math.max(0, Math.min(NJ - 1, Math.floor((z - RZs[0]) / (RZs[1] - RZs[0])))); return [x, Math.abs(z - zs(j)) < Math.abs(z - ze(j)) ? zs(j) : ze(j)]; };
const G = new Float32Array(nodes.length + 2), F = new Float32Array(nodes.length + 2), P = new Int32Array(nodes.length + 2);
export function walkRoute(ax, az, bx, bz) { // [[x, z, crossesARoad]]
  const s = kerb(ax, az), t = kerb(bx, bz), out = [[s.x, s.z, 0]], same = s.a === t.a && s.b === t.b; if (!same) { const S = nodes.length, T = S + 1, d = (n, p) => Math.hypot(nodes[n][0] - p.x, nodes[n][1] - p.z), h = n => Math.hypot(nodes[n][0] - t.x, nodes[n][1] - t.z), open = new Heap(F); G.fill(1e9); G[S] = 0; for (const n of [s.a, s.b]) { G[n] = d(n, s); F[n] = G[n] + h(n); P[n] = S; open.push(n); }
    while (open.a.length) { const n = open.pop(); if (n === T) break; if (n === t.a || n === t.b) { const c = G[n] + d(n, t); if (c < G[T]) { G[T] = c; F[T] = c; P[T] = n; open.push(T); } } for (const [m, l] of links[n]) { const c = G[n] + l; if (c < G[m] - 1e-3) { G[m] = c; F[m] = c + h(m); P[m] = n; open.push(m); } } }
    const r = []; for (let n = P[T]; n !== S; n = P[n]) r.unshift(n); r.forEach((n, i) => out.push([...nodes[n], i ? links[r[i - 1]].find(l => l[0] === n)?.[2] || 0 : 0])); }
  out.push([t.x, t.z, 0]); return out; }
