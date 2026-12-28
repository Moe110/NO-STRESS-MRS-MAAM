// Runs in the background: takes the triangles of one shape and works out coarser versions that use the same corner points.
import { MeshoptSimplifier as M } from '../vendor/meshoptimizer/meshopt_simplifier.js';

const STEPS = [.0015, .004, .01, .02, .04, .08, .16, .35]; // how far a surface may move, in metres
const round = (pos, ix) => { let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const i of ix) for (let k = 0; k < 3; k++) { const v = pos[i * 3 + k]; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; } const c = a.map((v, k) => (v + b[k]) / 2); let r = 0; for (const i of ix) { const d = Math.hypot(pos[i * 3] - c[0], pos[i * 3 + 1] - c[1], pos[i * 3 + 2] - c[2]); if (d > r) r = d; } return [...c, r]; };

// a big merged shape is cut into neighbourhoods. Pieces that hang together stay together, so there are no gaps
function cells(pos, ix, size) {
  const map = M.generatePositionRemap(pos, 3), up = Int32Array.from(map), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < ix.length; i += 3) { const a = root(map[ix[i]]), b = root(map[ix[i + 1]]); if (a !== b) up[b] = a; const c = root(map[ix[i + 2]]), d = root(a); if (c !== d) up[c] = d; }
  const mid = new Map(); for (let i = 0; i < ix.length; i++) { const r = root(map[ix[i]]); let q = mid.get(r); if (!q) mid.set(r, q = [0, 0, 0, 0, '']); q[0] += pos[ix[i] * 3]; q[1] += pos[ix[i] * 3 + 1]; q[2] += pos[ix[i] * 3 + 2]; q[3]++; }
  for (const q of mid.values()) q[4] = Math.floor(q[0] / q[3] / size) + '|' + Math.floor(q[1] / q[3] / size) + '|' + Math.floor(q[2] / q[3] / size);
  const by = new Map(); for (let i = 0; i < ix.length; i += 3) { const k = mid.get(root(map[ix[i]]))[4]; let l = by.get(k); if (!l) by.set(k, l = []); l.push(ix[i], ix[i + 1], ix[i + 2]); }
  return [...by.values()].map(l => Uint32Array.from(l));
}

// how thick the loose piece around a corner point is (four times its volume by its surface); open sheets count as endlessly thick
function slim(pos, ix) {
  const map = M.generatePositionRemap(pos, 3), up = Int32Array.from(map), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < ix.length; i += 3) { const a = root(map[ix[i]]); up[root(map[ix[i + 1]])] = a; up[root(map[ix[i + 2]])] = root(a); }
  const by = new Map(); for (let i = 0; i < ix.length; i += 3) { const r = root(map[ix[i]]), a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3; let q = by.get(r); if (!q) by.set(r, q = [0, 0, 0, 0, 0, pos[a], pos[a + 1], pos[a + 2]]); const ax = pos[a] - q[5], ay = pos[a + 1] - q[6], az = pos[a + 2] - q[7], bx = pos[b] - q[5], by_ = pos[b + 1] - q[6], bz = pos[b + 2] - q[7], cx = pos[c] - q[5], cy = pos[c + 1] - q[6], cz = pos[c + 2] - q[7];
    const ux = bx - ax, uy = by_ - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; q[0] += Math.hypot(nx, ny, nz) / 2; q[1] += nx / 2; q[2] += ny / 2; q[3] += nz / 2; q[4] += (ax * nx + ay * ny + az * nz) / 6; }
  const t = new Map(); for (const [r, q] of by) { const v = Math.abs(q[4]) * 4 / (q[0] || 1); t.set(r, Math.hypot(q[1], q[2], q[3]) > q[0] * .05 || v < 1e-7 ? [1e17, 1] : [v, q[0] / (v * v) > 25 ? .4 : .7]); } const open = [1e17, 1]; return i => t.get(root(map[i])) || open;
}

const area = (pos, ix) => { let s = 0; for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]; s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); } return s; };
// fur and feathers are thousands of loose strips: shuffle them, then any first part of the list is an even, thinner coat
function fur(id, pos, ix, scale) {
  const n = pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < ix.length; i += 3) { const a = root(ix[i]); up[root(ix[i + 1])] = a; up[root(ix[i + 2])] = root(a); }
  const by = new Map(); for (let i = 0; i < ix.length; i += 3) { const r = root(ix[i]); let l = by.get(r); if (!l) by.set(r, l = []); l.push(ix[i], ix[i + 1], ix[i + 2]); }
  const l = [...by.values()]; let s = 7; for (let i = l.length; i-- > 1;) { s = (s * 16807) % 2147483647; const j = s % (i + 1), t = l[i]; l[i] = l[j]; l[j] = t; } const all = n > 65535 ? new Uint32Array(ix.length) : new Uint16Array(ix.length); let at = 0; for (const q of l) { all.set(q, at); at += q.length; }
  const c = round(pos, ix), one = round(pos, l[0])[3], cut = f => { let k = 0; for (let i = 0; i < l.length * f; i++) k += l[i].length; return k; }; return { id, index: all, full: ix.length, parts: [{ c, lv: [[1, 0], [.65, .25], [.4, .6], [.22, 1.3], [.1, 3]].map(([f, e]) => ({ s: 0, n: cut(f), e: e * one })) }] };
}

onmessage = async ({ data: j }) => {
  await M.ready; const { id, pos, att, na, index, ranges, scale, size, prune, cards } = j, nv = pos.length / 3;
  try {
    let parts = ranges ? ranges.map(([s, n]) => index.slice(s, s + n)) : size ? cells(pos, index, size / scale) : [index.slice()];
    if (!ranges && parts.length > 90) { parts.sort((a, b) => b.length - a.length); parts = [...parts.slice(0, 89), Uint32Array.from(parts.slice(89).flatMap(l => [...l]))]; }
    if (cards) { postMessage(fur(id, pos, index, scale)); return; }
    const info = parts.map(ix => {
      const c = round(pos, ix), lv = [{ ix, e: 0 }], whole = M.getScale(pos, 3) || 1; let cur = ix, err = 0; const skin = area(pos, ix); // attribute weights are fractions of the whole shape
      if (ix.length >= 360) { const thick = slim(pos, ix), sort = (l, e) => { const rods = [], rest = []; for (let i = 0; i < l.length; i += 3) { const [t, k] = thick(l[i]), s = t * scale; if (s < 1e9 && s >= e * .35) (s < e / k ? rods : rest).push(l[i], l[i + 1], l[i + 2]); else if (s > 1e9 || !(prune || e >= .06)) rest.push(l[i], l[i + 1], l[i + 2]); } return [rods, rest]; };
        for (const step of STEPS) {
          if (step > c[3] * scale * .7) break; const e = step / scale, w = Array.from({ length: na }, (_, k) => (k < 3 ? 2.5 : 14) * e / whole);
          const flags = ['ErrorAbsolute', 'Sparse']; if (prune || step >= .06) flags.push('Prune'); if (step > .015) flags.push('Permissive');
          // rails, poles and strings are thinner than the allowed error long before they are too thin to see: they keep the shape they have until they really are. Small round things (flowers, bulbs) may get a bit rougher first
          const [rods, left] = sort(cur, step), rest = Uint32Array.from(left), room = e - err > 0 ? e - err : e * .5;
          const [q, got] = rest.length ? M.simplifyWithAttributes(rest, pos, 3, att, na, w, null, 0, room, flags) : [rest, 0], r = rods.length ? Uint32Array.from([...q, ...rods]) : q; err += got;
          if (r.length > cur.length * .72 || area(pos, r) < skin * .55 /* would lose too much of what it looks like */) { err -= got; continue; } cur = r; lv.push({ ix: r, e: Math.max(err, e * .8) }); if (r.length < 90) break;
        } }
      return { c, lv };
    });
    // level by level, so neighbours of the same level lie side by side and go out as one range
    let n = 0; for (const p of info) for (const l of p.lv) n += l.ix.length; const all = nv > 65535 || ranges ? new Uint32Array(n) : new Uint16Array(n); let at = 0; const most = Math.max(...info.map(p => p.lv.length));
    for (let k = 0; k < most; k++) for (const p of info) { const l = p.lv[k]; if (!l) continue; all.set(l.ix, at); l.s = at; l.n = l.ix.length; at += l.n; }
    postMessage({ id, index: all, full: info.reduce((s, p) => s + p.lv[0].n, 0), parts: info.map(p => ({ c: p.c, lv: p.lv.map(l => ({ s: l.s, n: l.n, e: l.e })) })) }, [all.buffer]);
  } catch (e) { postMessage({ id, fail: String(e) }); }
};
