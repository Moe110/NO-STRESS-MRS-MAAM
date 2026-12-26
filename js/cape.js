// The headland south of the beach: one height map that the ground mesh, feet, wheels and camera all read, with the cliff highway laid into it.
import * as T from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const CAPE = { x0: 206, x1: 356, z0: 186, z1: 462, w: 5.2, rail: 6.6 };
// the road leaves the grid at (206, 210), climbs along the cliffs and comes back at (206, 390)
const curve = new T.CatmullRomCurve3([[200, 210], [212, 210], [226, 210], [244, 212], [264, 221], [284, 238], [300, 262], [306, 288], [304, 314], [294, 340], [276, 364], [254, 380], [234, 388.5], [220, 390], [210, 390], [200, 390]].map(p => new T.Vector3(p[0], 0, p[1])), false, 'catmullrom', .5);
const N = 200, pts = curve.getSpacedPoints(N); export const LEN = curve.getLength();
const hill = (x, z) => 15 * ss(208, 292, x) * ss(196, 262, z) * (1 - ss(332, 398, z)), bumps = (x, z) => .5 * Math.sin(x * .13 + z * .07) + .35 * Math.sin(x * .05 - z * .19) + .25 * Math.sin(x * .31 + 1.3) * Math.sin(z * .27);
const raw = pts.map(p => hill(p.x, p.z)); // the road takes the average slope of the hill
export const ROAD = pts.map((p, i) => { let s = 0, n = 0; for (let k = -14; k <= 14; k++) { const w = 15 - Math.abs(k); s += raw[clamp(i + k, 0, N)] * w; n += w; } const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); return { x: p.x, z: p.z, h: (s / n) * ss(207, 222, p.x), tx: (b.x - a.x) / l, tz: (b.z - a.z) / l }; });
// lay-bys on the sea side: x, z, radius
const out = (i, d) => { const r = ROAD[i]; return [r.x + r.tz * d, r.z - r.tx * d, r.h]; };
export const VIEW = [[...out(96, 12), 11.5], [...out(133, 11), 10.5]].map(v => ({ x: v[0], z: v[1], h: v[2], r: v[3] }));
function near(x, z) { let b = 0, bd = 1e9; for (let i = 0; i <= N; i++) { const d = (ROAD[i].x - x) ** 2 + (ROAD[i].z - z) ** 2; if (d < bd) { bd = d; b = i; } } let d = 1e9, h = 0, side = 0; for (const i of [b - 1, b]) { if (i < 0 || i >= N) continue; const A = ROAD[i], B = ROAD[i + 1], ex = B.x - A.x, ez = B.z - A.z, t = clamp(((x - A.x) * ex + (z - A.z) * ez) / (ex * ex + ez * ez), 0, 1), px = A.x + ex * t, pz = A.z + ez * t, q = Math.hypot(x - px, z - pz); if (q < d) { d = q; h = A.h + (B.h - A.h) * t; side = (x - px) * ez - (z - pz) * ex; } } return { d, h, out: side > 0 }; }
function height(x, z) {
  const q = near(x, z); let d = q.d, h = q.h; for (const v of VIEW) { const e = Math.max(0, Math.hypot(x - v.x, z - v.z) - v.r); if (e < d) { d = e; h = v.h; } }
  const land = hill(x, z) + bumps(x, z) * ss(212, 236, x); let y = h + (land - h) * ss(6.4, 17, d);
  if (q.out) { const keep = ss(378, 396, z) * (1 - ss(262, 292, x)), s = ss(9, 16, d) * (1 - keep), low = -.5 - 5 * ss(222, 238, x); y += (low - y) * s; }
  return y * ss(206, 209, x) - (z > 440 ? .1 : 0);
}
/* ---- everything is looked up in a 2 m grid ---- */
const S = 2, NX = (CAPE.x1 - CAPE.x0) / S + 1, NZ = (CAPE.z1 - CAPE.z0) / S + 1, HM = new Float32Array(NX * NZ), OK = new Uint8Array(NX * NZ * 4), DR = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { HM[j * NX + i] = height(CAPE.x0 + i * S, CAPE.z0 + j * S); DR[j * NX + i] = near(CAPE.x0 + i * S, CAPE.z0 + j * S).d; }
const walk = (x, z) => { const q = near(x, z); if (q.d < CAPE.rail || !q.out && z > 200 && z < 398) return true; return VIEW.some(v => Math.hypot(x - v.x, z - v.z) < v.r - .6); };
for (let j = 0; j < NZ * 2; j++) for (let i = 0; i < NX * 2; i++) OK[j * NX * 2 + i] = walk(CAPE.x0 + i + .5, CAPE.z0 + j + .5) ? 1 : 0;
export const onCape = (x, z) => x > CAPE.x0 && x < CAPE.x1 && z > CAPE.z0 && z < CAPE.z1;
const lerp2 = (A, x, z) => { const u = clamp((x - CAPE.x0) / S, 0, NX - 1.001), v = clamp((z - CAPE.z0) / S, 0, NZ - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * NX + i; return a + b < 1 ? A[k] + (A[k + 1] - A[k]) * a + (A[k + NX] - A[k]) * b : A[k + NX + 1] + (A[k + NX] - A[k + NX + 1]) * (1 - a) + (A[k + 1] - A[k + NX + 1]) * (1 - b); }; // the same two triangles the mesh draws
export const capeY = (x, z) => lerp2(HM, x, z), roadD = (x, z) => lerp2(DR, x, z);
// where she may walk or drive: the road up to its rails, the lay-bys and the meadow inside the loop
export const capeOk = (x, z) => { if (!onCape(x, z)) return false; const i = (x - CAPE.x0) | 0, j = (z - CAPE.z0) | 0; if (!OK[j * NX * 2 + i]) return false; return true; };
export function capeMesh(grass, rock) { // two index sets on one grid: gentle slopes are meadow, steep ones bare rock
  const p = [], uvG = [], uvR = [], gi = [], ri = [], n = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = CAPE.x0 + i * S, z = CAPE.z0 + j * S, h = HM[j * NX + i], d = DR[j * NX + i]; p.push(x, h - (d < 4.4 ? .12 : 0), z); uvG.push(x / grass.userData.size, -z / grass.userData.size); uvR.push((x + z) / rock.userData.size * .8, (h * 1.1 + z * .2) / rock.userData.size); }
  const tri = (k, l, m) => { a.set(p[l * 3] - p[k * 3], p[l * 3 + 1] - p[k * 3 + 1], p[l * 3 + 2] - p[k * 3 + 2]); b.set(p[m * 3] - p[k * 3], p[m * 3 + 1] - p[k * 3 + 1], p[m * 3 + 2] - p[k * 3 + 2]); n.crossVectors(a, b).normalize(); (n.y < .8 ? ri : gi).push(k, l, m); };
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const k = j * NX + i; if (Math.max(HM[k], HM[k + 1], HM[k + NX], HM[k + NX + 1]) < -2.5 || CAPE.x0 + i * S < 212 && CAPE.z0 + j * S < 200) continue; tri(k, k + NX, k + 1); tri(k + 1, k + NX, k + NX + 1); }
  const pos = new T.Float32BufferAttribute(p, 3), all = new T.BufferGeometry(); all.setAttribute('position', pos); all.setIndex([...gi, ...ri]); all.computeVertexNormals(); return [[gi, uvG, grass], [ri, uvR, rock]].map(([ix, uv, m]) => { const g = new T.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', all.attributes.normal); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); const me = new T.Mesh(g, m); me.receiveShadow = true; me.matrixAutoUpdate = false; return me; });
}
