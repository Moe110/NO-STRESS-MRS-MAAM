// Kelp forests and sea grass: each kind is one instanced mesh whose leaves sway in the vertex shader and lean away from her when she walks through.
// They never block the way, and they stay off the roads, the doorsteps and the places where somebody stands.
import * as T from 'three';
import { QUAL } from './materials.js';
import { toon, softGround } from './sealook.js';

const PI = Math.PI;
// ribbons: [x, z, height, width, turn, lean]. waves: ruffled edges. colours run from the root to the tip
function leaves(list, seg, ruffle, c0, c1) {
  const p = [], n = [], c = [], ix = [], a = new T.Color(c0), b = new T.Color(c1), q = new T.Color();
  for (const [x, z, h, w, turn, lean] of list) { const cx = Math.cos(turn), cz = Math.sin(turn); for (let i = 0; i <= seg; i++) { const t = i / seg, r = Math.sin(Math.min(1, t * 1.12 + .1) * PI) ** .6 * w * (1 + ruffle * Math.sin(i * 2.4)), tw = turn + t * 1.1, tx = Math.cos(tw), tz = Math.sin(tw), o = t * t * lean, k = p.length / 3; q.copy(a).lerp(b, t ** 1.3);
    for (const s of [-1, 1]) { p.push(x + tx * r * s - cz * o, h * t, z + tz * r * s + cx * o); n.push(-tz, .35, tx); c.push(q.r, q.g, q.b); } if (i < seg) ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g;
}
// k: how far the tip travels; the wave runs up the plant, and everything within reach bends away from her
const sway = (k, H) => /* glsl */`sK = clamp( position.y / ${H.toFixed(2)}, 0.0, 1.0 ); { vec3 o = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz; float e = sK * sK, a = sT * 0.9 + o.x * 0.21 + o.z * 0.17 + phase * 2.0 - sK * 2.2; vec3 b = vec3( sin( a ) + 0.45 * sin( a * 2.3 + phase * 9.0 ), 0.0, 0.7 * cos( a * 0.83 ) + 0.3 * sin( a * 1.9 ) ) * e * ${k.toFixed(2)}; vec2 away = o.xz - sMe.xz; float m = length( away ); b.xz += away / max( m, 0.05 ) * smoothstep( 1.5, 0.2, m ) * smoothstep( 0.0, 0.4, sK ) * 0.55; transformed += b * inverse( mat3( modelMatrix * instanceMatrix ) ) ; transformed.y -= dot( b, b ) * 0.22; }`;

export function makeFlora(grid, OZ, keepOff) {
  const g = new T.Group(); let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(), V = new T.Vector3();
  const ok = (x, z, r) => !grid.edge(x, z) && grid.room(x, z) > r && softGround(x, z) && softGround(x + .9, z) && softGround(x - .9, z) && softGround(x, z + .9) && softGround(x, z - .9) && !keepOff.some(k => Math.hypot(k[0] - x, k[1] - z) < k[2]);
  const field = (geo, mat, spots) => { const m = new T.InstancedMesh(geo, mat, spots.length), ph = new Float32Array(spots.length), col = new T.Color(); spots.forEach(([x, z, k, tint], i) => { ph[i] = R(); m.setMatrixAt(i, M.compose(V.set(x, grid.ground(x, z) - .05, z + OZ), Q.setFromEuler(E.set(0, R() * 6.28, 0)), S.set(k * (.85 + R() * .3), k, k * (.85 + R() * .3)))); m.setColorAt(i, col.setHSL(.28 + tint * .09, .35, .62 + R() * .2)); }); geo.setAttribute('phase', new T.InstancedBufferAttribute(ph, 1)); m.computeBoundingSphere(); m.boundingSphere.radius += 3; g.add(m); };
  // the forests: a handful of groves around town, each one its own mesh so that groves behind the camera cost nothing
  const GROVES = [[30, 6, 8], [-18, 2, 7], [22, -34, 8], [-66, 18, 8], [88, -30, 10], [70, 22, 9], [34, 46, 9], [-24, -40, 8], [96, 8, 9], [48, -40, 9], [-70, -36, 8]], many = QUAL.low ? 26 : 54, W = [[.0, .0, 4.6, .15, 0, .5], [.22, .1, 3.7, .13, 1.4, -.4], [-.16, .2, 4.1, .14, 2.6, .45], [.05, -.24, 3.1, .12, 3.9, .6], [-.24, -.1, 2.4, .11, 5.1, -.5]], KG = () => leaves(QUAL.low ? W.slice(0, 4) : W, QUAL.low ? 8 : 12, .24, 0x31461d, 0xb7a245), kelp = toon({ vertexColors: true, side: T.DoubleSide }, { kind: 'leaf', wob: sway(.62, 4.6) });
  for (const [cx, cz, r] of GROVES) { const l = []; for (let i = 0; i < many * 4 && l.length < many; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * r, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d; if (ok(x, z, 1.1) && l.every(q => Math.hypot(q[0] - x, q[1] - z) > .75)) l.push([x, z, .55 + R() * .65 * (1.2 - d / r * .6), R()]); } if (l.length > 3) field(KG(), kelp, l); }
  // sea grass: thick on the meadow, in tufts along the way
  const tuft = [], blade = toon({ vertexColors: true, side: T.DoubleSide }, { kind: 'leaf', wob: sway(.16, .62) }), G = Array.from({ length: 9 }, (_, i) => [Math.sin(i * 2.4) * .05 * i ** .5, Math.cos(i * 2.4) * .05 * i ** .5, .34 + (i * 7 % 5) * .07, .017, i * 1.7, (i % 2 ? .22 : -.18)]), beds = [[54, 34, 24, QUAL.low ? 170 : 520], [20, 4, 16, 60], [-20, -6, 14, 60], [74, -10, 14, 60], [-60, 6, 16, 60], [40, -26, 12, 50]];
  for (const [cx, cz, r, n] of beds) { const l = []; for (let i = 0; i < n * 3 && l.length < (QUAL.low ? n * .6 : n); i++) { const a = R() * 6.28, d = Math.sqrt(R()) * r, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d; if (ok(x, z, .8)) l.push([x, z, .7 + R() * .8, R()]); } if (l.length) field(leaves(G, 4, 0, 0x2c5a2a, 0x9fd070), blade, l); }
  g.traverse(o => { o.castShadow = o.receiveShadow = false; }); return { g, end() { g.removeFromParent(); for (const m of g.children) { m.geometry.dispose(); m.dispose(); } kelp.dispose(); blade.dispose(); } };
}
