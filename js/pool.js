// The terrace pool: GPU ripple simulation, refracted caustics, a wetness map for the deck, screen-space refraction with
// depth absorption and dispersion, contact foam, pooled splash particles, and buoyancy + drag for swimmers and floating toys.
import * as T from 'three';
import { gfx, camera, renderer, fsMat, pass, FX } from './gfx.js';
import { U, POOL, WET, QUAL } from './materials.js';

const { x0: X0, x1: X1, z0: Z0, z1: Z1, y: WY, deep: D, base: B0 } = POOL, W = X1 - X0, L = Z1 - Z0, R = Math.random, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const inPool = (x, z) => x > X0 && x < X1 && z > Z0 && z < Z1;
// steps at the shallow end, then a level floor
export const bed = (x, z) => B0 + (!inPool(x, z) ? 0 : x < X0 + 2.4 ? Math.max(-D, -.28 - .27 * Math.floor((x - X0) / .4)) : -D);
// slow swell shared by the GPU surface and the CPU buoyancy
export const swell = (x, z, t) => .011 * Math.sin(x * 1.3 + t * 1.1) + .008 * Math.sin(z * 2.1 - t * 1.4 + x * .6) + .005 * Math.sin(x * 2.7 + z * 1.9 + t * 2.1);

/* ---------- tileable ripple texture: slope in rg, height in b, foam cells in a ---------- */
const ripple = (() => {
  const N = 256, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, w = [];
  for (let i = 0; i < 26; i++) { const k = 2 + r() * 9, a = r() * 6.283, x = Math.round(Math.cos(a) * k), y = Math.round(Math.sin(a) * k); if (x || y) w.push([x, y, r() * 6.283, 1 / Math.pow(Math.hypot(x, y), 1.25)]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0; for (const q of w) { const c = Math.sin((x * q[0] + y * q[1]) / N * 6.2832 + q[2]); v += q[3] * (1 - Math.abs(c)) * 1.6 + q[3] * c * .5; } h[y * N + x] = v; }
  const pt = Array.from({ length: 150 }, () => [r() * N, r() * N]), g = (a, b) => h[((b + N) % N) * N + (a + N) % N]; let lo = 1e9, hi = -1e9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 1e9, b = 1e9; for (const p of pt) { let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy); const q = dx * dx + dy * dy; if (q < a) { b = a; a = q; } else if (q < b) b = q; }
    const i = (y * N + x) * 4; d[i] = clamp(128 + (g(x + 1, y) - g(x - 1, y)) * 420, 0, 255); d[i + 1] = clamp(128 + (g(x, y + 1) - g(x, y - 1)) * 420, 0, 255); d[i + 2] = (h[y * N + x] - lo) / (hi - lo) * 255; d[i + 3] = 255 * clamp(1 - (Math.sqrt(b) - Math.sqrt(a)) / 9, 0, 1); }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
})();

/* ---------- simulation: height, velocity, foam ---------- */
const SX = QUAL.low ? 256 : 448, SZ = Math.round(SX * L / W), rt = (w, h, o = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });
let a = rt(SX, SZ), b = rt(SX, SZ), wa = rt(440, 320), wb = rt(440, 320); const ND = 10, drops = Array.from({ length: ND }, () => new T.Vector4()), stamps = Array.from({ length: ND }, () => new T.Vector4());
const cauRT = rt(QUAL.low ? 512 : 1024, QUAL.low ? 128 : 256, { wrapS: T.MirroredRepeatWrapping, wrapT: T.MirroredRepeatWrapping, generateMipmaps: false });
const simM = fsMat({ t: { value: null }, d: { value: drops }, n: { value: 0 } }, /* glsl */`uniform highp sampler2D t; uniform vec4 d[${ND}]; uniform int n;
void main(){ vec2 e = vec2( ${(1 / SX).toFixed(7)}, ${(1 / SZ).toFixed(7)} ); vec4 c = texture2D( t, vUv ), l = texture2D( t, vUv - vec2( e.x, 0. ) ), r = texture2D( t, vUv + vec2( e.x, 0. ) ), u = texture2D( t, vUv + vec2( 0., e.y ) ), o = texture2D( t, vUv - vec2( 0., e.y ) );
  c.g += ( ( l.r + r.r + u.r + o.r ) * .25 - c.r ) * 1.6; c.g *= .9925; c.r = ( c.r + c.g ) * .9988; c.b = mix( c.b, ( l.b + r.b + u.b + o.b ) * .25, .22 ) * .986 + clamp( abs( c.g ) * 6. - .05, 0., .12 );
  vec2 p = vUv * vec2( ${W.toFixed(3)}, ${L.toFixed(3)} ); for ( int i = 0; i < ${ND}; i ++ ) { if ( i >= n ) break; vec2 q = p - d[i].xy; float g = exp( - dot( q, q ) / ( d[i].z * d[i].z ) ); c.r += d[i].w * g; c.b += min( abs( d[i].w ) * 7., .9 ) * g; }
  gl_FragColor = vec4( clamp( c.r, -.5, .5 ), clamp( c.g, -.3, .3 ), min( c.b, 1.4 ), 1. ); }`, { precision: 'highp' });
const wetM = fsMat({ t: { value: null }, d: { value: stamps }, n: { value: 0 }, dry: { value: 0 }, slop: { value: 0 } }, /* glsl */`uniform sampler2D t; uniform vec4 d[${ND}]; uniform int n; uniform float dry, slop;
void main(){ vec2 p = vec2( ${WET.x}., ${WET.z}. ) + vUv * vec2( ${WET.w}., ${WET.d}. ); float w = texture2D( t, vUv ).r - dry; for ( int i = 0; i < ${ND}; i ++ ) { if ( i >= n ) break; vec2 q = p - d[i].xy; w = max( w, d[i].w * smoothstep( 1., .45, length( q ) / d[i].z ) ); }
  vec2 e = max( vec2( ${X0}., ${Z0}. ) - p, p - vec2( ${X1}., ${Z1}. ) ); float o = max( e.x, e.y ); w = max( w, ( .52 + slop ) * smoothstep( .5 + slop, .05, o ) ); gl_FragColor = vec4( max( w, 0. ), 0., 0., 1. ); }`);
const SURF = /* glsl */`uniform sampler2D sim, rip; uniform float time;
vec2 slope( vec2 p, vec2 uv ){ // two normal layers scrolling against each other + swell + simulated ripples
  vec2 s = ( texture2D( rip, p / 4.6 + time * vec2( .021, .013 ) ).rg + texture2D( rip, p.yx / 2.7 - time * vec2( .017, .026 ) ).gr - 1. ) * .13;
  s += vec2( .0143 * cos( p.x * 1.3 + time * 1.1 ) + .0048 * cos( p.y * 2.1 - time * 1.4 + p.x * .6 ), .0168 * cos( p.y * 2.1 - time * 1.4 + p.x * .6 ) );
  vec2 e = vec2( ${(1 / SX).toFixed(7)}, ${(1 / SZ).toFixed(7)} ); s += vec2( texture2D( sim, uv + vec2( e.x, 0. ) ).r - texture2D( sim, uv - vec2( e.x, 0. ) ).r, texture2D( sim, uv + vec2( 0., e.y ) ).r - texture2D( sim, uv - vec2( 0., e.y ) ).r ) / ( 2. * ${(W / SX).toFixed(6)} ); return s; }\n`;
const simU = { value: null }, ripU = { value: ripple }, off = new T.Vector2(X0, Z0);

/* ---------- caustics: refract a grid of sun rays through the surface; light piles up where the grid folds ---------- */
const cScene = new T.Scene(), cCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
{ const g = new T.PlaneGeometry(2, 2, QUAL.low ? 200 : 420, QUAL.low ? 50 : 100), m = new T.ShaderMaterial({ uniforms: { sim: simU, rip: ripU, time: gfx.uTime, sun: U.uSunW }, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor, depthTest: false, depthWrite: false, side: T.DoubleSide,
  vertexShader: SURF + /* glsl */`uniform vec3 sun; varying vec2 o, n; void main(){ vec2 q = uv * 1.12 - .06, S = vec2( ${W.toFixed(3)}, ${L.toFixed(3)} ), p = q * S; vec2 s = slope( p + vec2( ${X0}., ${Z0}. ), clamp( q, 0., 1. ) ); vec3 L = - normalize( vec3( sun.x, max( sun.y, .35 ), sun.z ) );
    vec3 r = refract( L, normalize( vec3( - s.x, 1., - s.y ) ), .7518 ), f = refract( L, vec3( 0., 1., 0. ), .7518 ); o = p; n = p + ( r.xz / - r.y - f.xz / - f.y ) * 2.1; gl_Position = vec4( n / S * 2. - 1., 0., 1. ); }`,
  fragmentShader: 'varying vec2 o, n; void main(){ float A = length( dFdx( o ) ) * length( dFdy( o ) ), B = length( dFdx( n ) ) * length( dFdy( n ) ); gl_FragColor = vec4( vec3( min( A / max( B, 1e-6 ), 7. ) ), 1. ); }' });
const me = new T.Mesh(g, m); me.frustumCulled = false; cScene.add(me); }

/* ---------- the surface ---------- */
const pScene = new T.Scene(), refr = QUAL.low ? 60 : 160;
const surfM = new T.ShaderMaterial({
  uniforms: { sim: simU, rip: ripU, time: gfx.uTime, tScene: { value: gfx.shared.scene }, tDepth: gfx.shared.depth, iVP: gfx.shared.iVP, uPlanar: U.uPlanar, uPlanarM: U.uPlanarM, uPlanarOn: U.uPlanarOn, res: { value: new T.Vector2() }, amb: { value: new T.Color(1, 1, 1) }, sun: U.uSunW, sunC: { value: new T.Color() } }, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec3 wp; varying vec2 q;' + SURF + /* glsl */`void main(){ vec4 w = modelMatrix * vec4( position, 1. ); q = ( w.xz - vec2( ${X0}., ${Z0}. ) ) / vec2( ${W.toFixed(3)}, ${L.toFixed(3)} );
    w.y += .011 * sin( w.x * 1.3 + time * 1.1 ) + .008 * sin( w.z * 2.1 - time * 1.4 + w.x * .6 ) + .005 * sin( w.x * 2.7 + w.z * 1.9 + time * 2.1 ) + texture2D( sim, q ).r * .8; wp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: 'varying vec3 wp; varying vec2 q; uniform sampler2D tScene, tDepth, uPlanar; uniform mat4 iVP, uPlanarM; uniform float uPlanarOn; uniform vec2 res; uniform vec3 amb, sun, sunC;' + SURF + /* glsl */`
  vec3 at( vec2 u ){ vec4 p = iVP * vec4( u * 2. - 1., texture2D( tDepth, u ).x * 2. - 1., 1. ); return p.xyz / p.w; }
  void main(){ vec2 uv = gl_FragCoord.xy / res; if ( texture2D( tDepth, uv ).x < gl_FragCoord.z - .000004 ) discard;
    vec2 s = slope( wp.xz, q ); vec3 n = normalize( vec3( - s.x, 1., - s.y ) ), V = normalize( cameraPosition - wp ); float dist = length( cameraPosition - wp );
    vec3 b0 = at( uv ); float th0 = length( b0 - wp ), k = min( th0, 1.4 ) * .34 / max( dist * .32, 1. ); // refraction grows with depth and shrinks with distance
    vec2 o = - ( viewMatrix * vec4( n.x, 0., n.z, 0. ) ).xy * k; vec3 col; vec3 ab;
    vec2 ur = clamp( uv + o * .93, .001, .999 ), ug = clamp( uv + o, .001, .999 ), ub = clamp( uv + o * 1.08, .001, .999 ); // blue bends more than red
    vec3 bp = at( ug ); if ( bp.y > wp.y + .01 || length( cameraPosition - bp ) < dist ) { ur = ug = ub = uv; bp = b0; }
    col = vec3( texture2D( tScene, ur ).r, texture2D( tScene, ug ).g, texture2D( tScene, ub ).b );
    float th = length( bp - wp ); ab = exp( - th * vec3( .42, .075, .05 ) ); col = col * ab + vec3( .012, .17, .2 ) * amb * ( 1. - exp( - th * .3 ) );
    float f = .02 + .98 * pow( 1. - max( dot( n, V ), 0. ), 5. ); vec3 r = reflect( - V, n ), R = amb * .35;
    if ( uPlanarOn > .5 ) { vec4 c = uPlanarM * vec4( wp.x, ${WY}, wp.z, 1. ); R = min( textureLod( uPlanar, clamp( c.xy / c.w + n.xz * .22, .002, .998 ), 1. ).rgb, vec3( 9. ) ); }
    col = mix( col, R, clamp( f * 1.15 + .015, 0., 1. ) ); col += sunC * pow( max( dot( r, sun ), 0. ), 900. ) * 1.5;
    // foam: churned water from the simulation, plus a thin line wherever something touches the surface
    vec4 sm = texture2D( sim, q ); vec2 e2 = min( q, 1. - q ) * vec2( ${W.toFixed(3)}, ${L.toFixed(3)} ); float edge = min( e2.x, e2.y ), cell = texture2D( rip, wp.xz * 1.7 + n.xz * .6 ).a * .6 + texture2D( rip, wp.zx * 3.9 - time * .02 ).a * .4;
    float fo = clamp( sm.b, 0., 1. ) * .9 + smoothstep( .13, .0, th0 ) * .5 + smoothstep( .11, .0, edge ) * ( .22 + abs( sm.g ) * 14. ); fo = smoothstep( .98 - fo * .8, 1.25 - fo * .72, cell + .2 );
    col = mix( col, amb * vec3( 1.15, 1.2, 1.2 ), clamp( fo, 0., .85 ) ); gl_FragColor = vec4( col, 1. ); }`,
});
{ const g = new T.PlaneGeometry(W, L, refr * 2, Math.round(refr * .5)); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, surfM); m.position.set(POOL.cx, WY, POOL.cz); m.frustumCulled = false; pScene.add(m); }

/* ---------- pooled splash droplets ---------- */
const NP = QUAL.low ? 260 : 700, pp = new Float32Array(NP * 3), pv = new Float32Array(NP * 3), pl = new Float32Array(NP), ps = new Float32Array(NP * 2); let head = 0, live = 0; const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pp, 3).setUsage(T.DynamicDrawUsage)); pg.setAttribute('sz', new T.BufferAttribute(ps, 2).setUsage(T.DynamicDrawUsage));
const dropM = new T.ShaderMaterial({ uniforms: { tDepth: gfx.shared.depth, res: surfM.uniforms.res, amb: surfM.uniforms.amb }, transparent: true, depthTest: false, depthWrite: false,
  vertexShader: 'attribute vec2 sz; varying float a; uniform vec2 res; void main(){ vec4 p = viewMatrix * vec4( position, 1. ); a = sz.y; gl_Position = projectionMatrix * p; gl_PointSize = clamp( sz.x * res.y * projectionMatrix[1][1] / max( - p.z, .1 ), 1., 40. ); if ( a <= 0. ) gl_Position = vec4( 2., 2., 2., 1. ); }',
  fragmentShader: 'varying float a; uniform sampler2D tDepth; uniform vec2 res; uniform vec3 amb; void main(){ if ( texture2D( tDepth, gl_FragCoord.xy / res ).x < gl_FragCoord.z ) discard; vec2 q = gl_PointCoord * 2. - 1.; float r = dot( q, q ); if ( r > 1. ) discard; float hi = smoothstep( .35, .0, length( q - vec2( -.3, -.35 ) ) ); gl_FragColor = vec4( amb * ( .75 + .5 * r + hi * 2.2 ), a * ( .3 + .5 * r + hi * .5 ) ); }' });
const pts = new T.Points(pg, dropM); pts.frustumCulled = false; pts.renderOrder = 2; pScene.add(pts);
function emit(x, y, z, vx, vy, vz, s) { const i = head; head = (head + 1) % NP; pp[i * 3] = x; pp[i * 3 + 1] = y; pp[i * 3 + 2] = z; pv[i * 3] = vx; pv[i * 3 + 1] = vy; pv[i * 3 + 2] = vz; pl[i] = 1.6; ps[i * 2] = s; ps[i * 2 + 1] = 1; live = 2; }

/* ---------- public actions ---------- */
let nd = 0, ns = 0, slop = 0;
export function ripplePool(x, z, amp, r = .2) { if (nd < ND && inPool(x, z)) drops[nd++].set(x - X0, z - Z0, r, amp); }
export function wetSpot(x, z, r, amt = 1) { if (ns < ND) stamps[ns++].set(x, z, r, amt); }
export function burst(x, z, power = 1) { // a crown of droplets, a cavity in the water and a slop over the edge
  ripplePool(x, z, -.16 * Math.min(power, 1.6), .26 + power * .14); const n = Math.min(NP * .45, 34 + power * 110) | 0;
  for (let i = 0; i < n; i++) { const q = R() * 6.283, s = (.35 + R() * 1.5) * power, c = Math.cos(q), d = Math.sin(q), r = .12 + R() * .2; emit(x + c * r, WY + .03, z + d * r, c * s, (1.1 + R() * 3) * (.45 + power * .55), d * s, .006 + R() * R() * .022); } slop = Math.min(1.1, slop + power * .4);
}
export function drip(x, y, z) { emit(x, y, z, (R() - .5) * .2, 0, (R() - .5) * .2, .007 + R() * .006); }

/* ---------- floating toys: buoyancy, drag, tilt with the surface ---------- */
export const floats = [];
export function addFloat(g, r, h, x, z, o = {}) { const f = { g, r, h, x, z, y: WY, vx: 0, vz: 0, vy: 0, ry: R() * 6, w: 0, tm: 0, ...o }; g.position.set(x, WY, z); floats.push(f); return f; }
export const removeFloat = f => { const i = floats.indexOf(f); if (i >= 0) floats.splice(i, 1); };
function stepFloats(dt, t, px, pz, pv0) {
  for (const f of floats) { const s = WY + swell(f.x, f.z, t), sub = clamp((s - f.y + f.h) / (2 * f.h), 0, 1); f.vy += (-9.8 + 9.8 * sub * 2.4) * dt; const c = Math.exp(-dt * (sub > 0 ? 4.2 : .05)); f.vy *= c; f.y += f.vy * dt;
    f.vx += (Math.sin(t * .13 + f.z) * .045 - (swell(f.x + .2, f.z, t) - swell(f.x - .2, f.z, t)) * 6) * dt; f.vz += (Math.cos(t * .11 + f.x) * .04 - (swell(f.x, f.z + .2, t) - swell(f.x, f.z - .2, t)) * 6) * dt; const k = Math.exp(-dt * .7); f.vx *= k; f.vz *= k;
    const dx = f.x - px, dz = f.z - pz, d = Math.hypot(dx, dz) || 1, m = f.r + .3; if (d < m && px > X0) { const q = (m - d) * 9 * dt * (1 + pv0); f.vx += dx / d * q * 4; f.vz += dz / d * q * 4; f.w += (R() - .5) * q * 8; }
    for (const o of floats) if (o !== f) { const ex = f.x - o.x, ez = f.z - o.z, e = Math.hypot(ex, ez) || 1; if (e < f.r + o.r) { f.vx += ex / e * dt * 3; f.vz += ez / e * dt * 3; } }
    f.x += f.vx * dt; f.z += f.vz * dt; if (f.x < X0 + 2.4 + f.r) { f.x = X0 + 2.4 + f.r; f.vx = Math.abs(f.vx) * .5; } if (f.x > X1 - f.r) { f.x = X1 - f.r; f.vx *= -.5; } if (f.z < Z0 + f.r) { f.z = Z0 + f.r; f.vz = Math.abs(f.vz) * .5; } if (f.z > Z1 - f.r) { f.z = Z1 - f.r; f.vz *= -.5; }
    f.w *= Math.exp(-dt * .8); f.ry += (f.w + .05) * dt; f.tm -= dt; const v = Math.hypot(f.vx, f.vz); if (f.tm < 0 && (v > .12 || Math.abs(f.vy) > .15)) { f.tm = .16; ripplePool(f.x, f.z, -.012 - Math.min(v, 1) * .02, f.r * .7); }
    f.g.position.set(f.x, f.y + (f.lift || 0), f.z); f.g.rotation.set((swell(f.x, f.z + .3, t) - swell(f.x, f.z - .3, t)) * 2.2 - f.vz * .12, f.ry, -(swell(f.x + .3, f.z, t) - swell(f.x - .3, f.z, t)) * 2.2 + f.vx * .12, 'YXZ'); if (f.it) { f.it.x = f.x; f.it.z = f.z; } }
}

/* ---------- per frame ---------- */
const box = new T.Box3(new T.Vector3(X0 - 1, B0 - 2, Z0 - 1), new T.Vector3(X1 + 1, B0 + 1, Z1 + 1)), fr = new T.Frustum(), pm = new T.Matrix4(); let acc = 0, primed = false, idle = 0;
export const swimmer = { x: 0, z: 0, v: 0 };
const flip = () => { const u = simM.uniforms; u.n.value = nd; u.t.value = a.texture; pass(simM, b); [a, b] = [b, a]; nd = 0; };
gfx.pool = {
  visible: false,
  step(dt) {
    const p = camera.position, near = Math.hypot(p.x - POOL.cx, p.z - POOL.cz) < 42 && p.y < B0 + 30; if (near) { pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm); } this.visible = near && p.y > WY && fr.intersectsBox(box) && !!FX.water;
    U.uCauOn.value = near && FX.water ? (gfx.night ? .5 : 1) : 0; if (!near) { nd = ns = 0; return; }
    if (!primed) { primed = true; renderer.setClearColor(0, 0); for (const r of [a, b, wa, wb, cauRT]) { renderer.setRenderTarget(r); renderer.clear(); } U.uCau.value = cauRT.texture; }
    acc = Math.min(acc + dt, .05); idle += dt; if (idle > .7) { idle = 0; ripplePool(X0 + R() * W, Z0 + R() * L, .012, .22); } let n = 0;
    while (acc >= 1 / 60 && n++ < 3) { acc -= 1 / 60; stepFloats(1 / 60, gfx.t, swimmer.x, swimmer.z, swimmer.v); flip(); stepDrops(1 / 60); } simU.value = a.texture;
    { const u = wetM.uniforms; slop = Math.max(0, slop - dt * .5); u.t.value = wa.texture; u.n.value = ns; u.dry.value = dt / 26; u.slop.value = slop; pass(wetM, wb); [wa, wb] = [wb, wa]; ns = 0; U.uWet.value = wa.texture; }
    if (this.visible) { renderer.setRenderTarget(cauRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(cScene, cCam); }
  },
  draw(target) { const u = surfM.uniforms, n = gfx.night; u.res.value.copy(gfx.res); u.amb.value.setRGB(n ? .07 : .85, n ? .09 : .9, n ? .13 : .92); u.sunC.value.copy(U.uSunC.value); pts.visible = live > 0; const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(target); renderer.render(pScene, camera); renderer.autoClear = ac; },
};
function stepDrops(dt) { if (live <= 0) return; live -= dt; for (let i = 0; i < NP; i++) { if (pl[i] <= 0) continue; pl[i] -= dt; const j = i * 3; pv[j + 1] -= 9.8 * dt; const k = 1 - dt * .6; pv[j] *= k; pv[j + 2] *= k; pp[j] += pv[j] * dt; pp[j + 1] += pv[j + 1] * dt; pp[j + 2] += pv[j + 2] * dt; const w = inPool(pp[j], pp[j + 2]); if (pv[j + 1] < 0 && pp[j + 1] < (w ? WY : B0 + .01)) { if (w) { if (R() < .16) ripplePool(pp[j], pp[j + 2], .014, .09); } else if (R() < .5) wetSpot(pp[j], pp[j + 2], .07 + R() * .12, .9); pl[i] = 0; } ps[i * 2 + 1] = pl[i] > 0 ? Math.min(1, pl[i] * 3) : 0; } pg.attributes.position.needsUpdate = pg.attributes.sz.needsUpdate = true; }
