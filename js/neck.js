// The parts of her head the scan never had: the back of the skull and neck, and the ears.
// The scan's skin stops in a ragged edge behind the jaw (long hair used to cover it). One smooth surface takes over there:
// it starts exactly on the scanned cheek, follows a skull and neck shape, and runs down inside the collar.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { register } from './materials.js';
import { sampler, nearest, skinned } from './skin.js';

const V = (x, y, z) => new T.Vector3(x, y, z), PI = Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

export function makeNeck({ head, body, geo, pos, bodyP, skin, mS, O, wide, back, top, B, u, on, dir }) {
  const ray = new T.Raycaster(), a = V().setFromMatrixPosition(B.Neck.matrixWorld), b = V().setFromMatrixPosition(B.Head.matrixWorld);
  const mB = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ side: T.DoubleSide })); mB.geometry.setAttribute('position', new T.Float32BufferAttribute(Array.from(body.geometry.index.array).flatMap(i => bodyP[i].toArray()), 3));
  const nz = y => { const t = clamp((y - a.y) / (b.y - a.y), 0, 1); return mix(a.z, b.z, t); }, cz = y => mix(O.z - .012, nz(y) + .008, sm(O.y - .04, O.y - .15, y));
  const shoot = (m, y, az, far = m === mB ? .3 : .16) => { ray.set(V(O.x, y, cz(y)), V(Math.sin(az), 0, Math.cos(az))); let d = 0; for (const h of ray.intersectObject(m, false)) if (h.distance < far) d = Math.max(d, h.distance); return d; };
  // how thick the scanned neck is, where it is clean on both sides
  let rn = 0, k = 0; for (let y = O.y - .16; y > O.y - .2; y -= .01) for (const s of [-1, 1]) for (const z of [1.1, 1.3, 1.5]) { const d = shoot(mS, y, s * z); if (d > .03 && d < .08) { rn += d; k++; } } rn = k ? rn / k : .053;
  const field = p => { const x = p.x - O.x, y = p.y - O.y, z = p.z - O.z, A = wide * .95, H = top * 1.0, C = back * .95, k0 = Math.hypot(x / A, y / H, z / C), k1 = Math.hypot(x / A / A, y / H / H, z / C / C), e = k0 * (k0 - 1) / Math.max(k1, 1e-5), n = Math.hypot(x, (p.z - nz(p.y) + .004) * .92) - rn, q = clamp(.5 + .5 * (n - e) / .034, 0, 1); return mix(n, e, q) - .034 * q * (1 - q); };
  const form = (y, az) => { const p = V(), sx = Math.sin(az), c = Math.cos(az), z0 = cz(y); let r = .02; for (let i = 0; i < 26; i++) { p.set(O.x + sx * r, y, z0 + c * r); r = clamp(r - field(p) * .9, .01, .14); } return r; };

  /* ---- where the clean scanned skin ends, per height, the same on both sides ---- */
  const Y0 = O.y + .03, Y1 = O.y - .24, NY = 28, cut = [], off = [[], []];
  for (let j = 0; j <= NY; j++) { const y = mix(Y0, Y1, j / NY); let c = 9; for (const s of [-1, 1]) { let z = .6; while (z < 1.7 && shoot(mS, y, s * z)) z += .03; c = Math.min(c, z - mix(.2, .1, sm(O.y - .03, O.y - .1, y))); } cut.push(clamp(c, .56, mix(1.16, 1.3, sm(O.y - .08, O.y - .15, y)))); }
  for (let n = 0; n < 2; n++) { const c = cut.slice(); for (let j = 0; j <= NY; j++) cut[j] = Math.min(c[j], (c[Math.max(0, j - 1)] + 2 * c[j] + c[Math.min(NY, j + 1)]) / 4); }
  const at = (l, y) => { const t = clamp((Y0 - y) / (Y0 - Y1), 0, 1) * NY, i = Math.min(NY - 1, t | 0); return mix(l[i], l[i + 1], t - i); };
  for (const s of [0, 1]) for (let j = 0; j <= NY; j++) { const y = mix(Y0, Y1, j / NY), z = (s ? 1 : -1) * cut[j], h = shoot(mS, y, z); off[s].push(h ? clamp(h - form(y, z), -.03, .03) : 0); }
  for (const l of off) for (let n = 0; n < 2; n++) { const c = l.slice(); for (let j = 1; j < NY; j++) l[j] = (c[j - 1] + 2 * c[j] + c[j + 1]) / 4; }
  const wrap = p => Math.atan2(p.x - O.x, p.z - cz(p.y));

  /* ---- the surface ---- */
  const NC = 64, NR = 40, p = [], uv = [], id = [], z0 = .4, YB = [], RB = []; for (let i = 0; i <= NC; i++) { const az = mix(z0, 2 * PI - z0, i / NC); let y = O.y - .3; while (y < O.y - .13 && shoot(mB, y, az)) y += .006; YB.push(y); RB.push(shoot(mB, y - .008, az) || .09); }
  { const c = RB.slice(); for (let i = 1; i < NC; i++) RB[i] = Math.max(c[i - 1], c[i], c[i + 1]); }
  for (let n = 0; n < 1; n++) for (const l of [YB, RB]) { const c = l.slice(); for (let i = 1; i < NC; i++) l[i] = (c[i - 1] + 2 * c[i] + c[i + 1]) / 4; } const yLow = Math.min(...YB) - .03;
  for (let i = 0; i <= NC; i++) { const az = mix(z0, 2 * PI - z0, i / NC), za = az > PI ? az - 2 * PI : az, side = za > 0 ? 1 : 0, bk = Math.abs(za); const yb = YB[i], rb = RB[i], end = yLow, yn = Math.min(O.y - .085, yb + .085);
    for (let j = 0; j <= NR; j++) { const y = mix(Y0, end, j / NR), c = at(cut, y); let r; if (bk < c) { const h = y > Y1 ? shoot(mS, y, za) : 0; r = (h || form(y, za) + at(off[side], y)) - .0016 - .004 * sm(c, c - .2, bk); r -= .004 * sm(O.y - .02, Y0, y); } else r = form(y, za) + at(off[side], y) * (1 - sm(c, c + .6, bk)) - .0016 * (1 - sm(c, c + .1, bk)) - .012 * sm(O.y, Y0, y);
      if (y < yn && bk > c) { const t = clamp((yn - y) / (yn - yb), 0, 1); r = mix(r, Math.max(r, rb), t ** 2 * sm(1.6, 2.2, bk)); const h = shoot(mB, y, za); if (h) r = Math.min(r, h - .005); else if (y < yb) r = rb - .002; }
      p.push(O.x + Math.sin(za) * r, y, cz(y) + Math.cos(za) * r); uv.push(.42 + .16 * i / NC, .3 + .06 * j / NR); if (i < NC && j < NR) { const q = i * (NR + 1) + j; id.push(q, q + 1, q + NR + 1, q + NR + 1, q + 1, q + NR + 2); } } }
  { const q = p.slice(), W = NR + 1; for (let i = 1; i < NC; i++) { const za = mix(z0, 2 * PI - z0, i / NC), bk = za > PI ? 2 * PI - za : za; for (let j = 1; j < NR; j++) { const e = (i * W + j) * 3, w = .5 * sm(at(cut, q[e + 1]) + .05, at(cut, q[e + 1]) + .3, bk); if (w) for (const x of [0, 2]) p[e + x] = mix(q[e + x], (q[e + x - 3] + q[e + x + 3] + q[e + x - W * 3] + q[e + x + W * 3]) / 4, w); } } }

  const mat = register(new T.MeshPhysicalMaterial({ clearcoat: 1, map: head.material.map, normalMap: head.material.normalMap, normalScale: new T.Vector2(0, 0), roughnessMap: head.material.roughnessMap, roughness: 1, side: T.DoubleSide }), { human: { kind: 'head', u, sway: true } });
  let nape = null;
  const finish = (g, wOf, fl, name) => { const c = g.attributes.position.count; g.setAttribute('_sway', new T.Float32BufferAttribute(new Float32Array(c), 1)); g.setAttribute('_fl', new T.Float32BufferAttribute(fl || new Float32Array(c).fill(1), 1)); const w = [], t = g.attributes.position; for (let i = 0; i < c; i++) w.push(wOf(V().fromBufferAttribute(t, i))); return skinned(g, w, head, mat, name); };
  { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals(); const n = g.attributes.normal, m = (NC / 2 | 0) * (NR + 1) + 4; if (n.getZ(m) > 0) { for (let i = 0; i < id.length; i += 3) { const s = id[i]; id[i] = id[i + 1]; id[i + 1] = s; } g.setIndex(id); g.computeVertexNormals(); }
    const sH = sampler(head), sB = sampler(body), face = new Set(skin), sF = { pos: sH.pos.filter((_, i) => face.has(i)), bones: sH.bones.filter((_, i) => face.has(i)) }; const hb = body.skeleton.bones.indexOf(B.Head);
    // what lies under the hair has to move with the head, or it would come through when she looks down
    nape = finish(g, q => { const l = nearest([sF, sB], q, 5), c = at(cut, q.y), k = sm(O.y - .125, O.y - .06, q.y) * sm(c, c + .3, Math.abs(wrap(q))); if (k < .01) return l; const r = l.map(([b, w]) => [b, w * (1 - k)]), h = r.find(x => x[0] === hb); h ? h[1] += k : r.push([hb, k]); return r.sort((x, y) => y[1] - x[1]).slice(0, 4); }, null, 'nape'); }

  /* ---- ears: a bowl, the inner and outer fold, the little flap in front and a soft lobe ---- */
  const hb = head.skeleton.bones.indexOf(B.Head), ears = []; {
    const rim = new T.CatmullRomCurve3([[.0112, .002], [.0105, .015], [.004, .028], [-.0065, .0305], [-.016, .022], [-.0185, .008], [-.0155, -.007], [-.009, -.0185], [-.002, -.028], [.0055, -.027], [.0085, -.017], [.0095, -.007]].map(([z, y]) => V(0, y, z)), true, 'centripetal'), NA = 48, prof = [[.02, .0], [.2, .0004], [.36, .002], [.5, .0072], [.62, .009], [.74, .0068], [.84, .0072], [.92, .0112], [.985, .0108], [1.01, .0075], [.95, .003], [.8, -.004]];
    for (const s of [-1, 1]) { const P = [], F = [], I = [], U = [], q = V(), c0 = V(0, .001, -.001); for (let i = 0; i <= NA; i++) { rim.getPointAt(i / NA % 1, q); const th = Math.atan2(q.y - c0.y, q.z - c0.z), front = Math.exp(-((th / .85) ** 2)), low = sm(-.35, -.85, Math.sin(th)); prof.forEach(([r, h], j) => { const z = c0.z + (q.z - c0.z) * r, y = c0.y + (q.y - c0.y) * r; let e = mix(h, j > 9 ? h : .0062 * sm(.1, .7, r) + .0014 * Math.sin(Math.min(1, r) * PI), low); e = mix(e, j > 9 ? -.004 : .0012 + .0016 * r, front); e += .0052 * Math.exp(-(((z - .0068) / .0034) ** 2) - (((y + .004) / .0052) ** 2)) * (j > 9 ? 0 : 1); P.push(s * e, y, z); U.push(.47, .33); F.push(1 + (j > 9 ? .3 : .75 * sm(.0062, .0005, e) * sm(.75, .35, r) + .25 * Math.exp(-(((r - .76) / .09) ** 2)) * (1 - low) * (1 - front))); if (i < NA && j < prof.length - 1) { const k = i * prof.length + j; s > 0 ? I.push(k, k + 1, k + prof.length, k + prof.length, k + 1, k + prof.length + 1) : I.push(k, k + prof.length, k + 1, k + prof.length, k + prof.length + 1, k + 1); } }); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); { const n = g.attributes.normal, m = prof.length; for (let j = 0; j < m; j++) { const x = V().fromBufferAttribute(n, j).add(V().fromBufferAttribute(n, NA * m + j)).normalize(); n.setXYZ(j, x.x, x.y, x.z); n.setXYZ(NA * m + j, x.x, x.y, x.z); } }
      g.rotateX(-.14); g.rotateY(s * -.36); g.rotateZ(s * -.1); const c = on(dir(s * 1.5, -.3), 0), y = c.y, r = form(y, s * 1.5) + at(off[s > 0 ? 1 : 0], y) * .3; g.translate(O.x + Math.sin(s * 1.5) * r + s * .0015, y, cz(y) + Math.cos(1.5) * r); const m = finish(g, () => [[hb, 1]], F, 'ear'); m.userData.ear = 1; ears.push(m); } }

  /* ---- the face for hairstyles that show the ears: the ragged part behind the cut is left out, painted-on hair fades to skin ---- */
  const fl = new Float32Array(pos.length), out = new Uint8Array(pos.length); pos.forEach((q, i) => { const z = Math.abs(wrap(q)), c = at(cut, q.y), h = sm(O.y + .012, O.y - .02, q.y) * (q.y > Y1 ? 1 : 0); fl[i] = Math.min(.999, sm(c - .5, c - .08, z) * h * sm(Y1, Y1 + .05, q.y)); out[i] = z > c + .02 && q.y > Y1 && q.y < Y0 ? 1 : 0; }); geo.setAttribute('_fl', new T.Float32BufferAttribute(fl, 1));
  const tied = []; for (let i = 0; i < skin.length; i += 3) if (!(out[skin[i]] && out[skin[i + 1]] && out[skin[i + 2]])) tied.push(skin[i], skin[i + 1], skin[i + 2]);
  for (let i = 0; i < p.length; i += 3) bodyP.push(V(p[i], p[i + 1], p[i + 2])); mB.geometry.dispose(); return { tied, ears, nape };
}
