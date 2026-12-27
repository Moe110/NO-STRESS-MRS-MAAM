// The look of the undersea world: one light shader for everything (cheap enough for phones), sky, light shafts, bubbles, air helmets and the bubble curtain.
import * as T from 'three';
import { scene, camera, gfx } from './gfx.js';
import { QUAL } from './materials.js';

const R = Math.random, PI = Math.PI;
export const SEA = { t: { value: 0 }, lit: { value: new T.Color(1.3, 1.26, 1.16) }, dim: { value: new T.Color(.56, .74, .86) }, caus: { value: 1 }, sun: { value: new T.Vector3(.35, .86, .36).normalize() }, me: { value: new T.Vector3() } };
export const FOG = new T.Color(0x2f9db8), TOP = new T.Color(0xa9f0ea), DEEP = new T.Color(0x14607f);
const CAUS = /* glsl */`uniform float sT, sC; uniform vec3 sL, sD, sS; varying vec3 sW, sN;
  float caustic( vec2 p ) { vec2 q = p + vec2( sin( p.y * 1.7 + sT ), cos( p.x * 1.5 - sT * 0.8 ) ) * 0.55; float a = abs( sin( q.x * 1.9 + sin( q.y * 1.3 + sT * 0.7 ) ) ), b = abs( sin( q.y * 2.1 + sin( q.x * 1.6 - sT * 0.9 ) ) ); return pow( 1.0 - min( a, b ), 7.0 ); }`;
const made = new Set();
// flat colours, a soft sun from above, a cool shadow side and moving net-like light on whatever looks up
export function toon(o = {}, x = {}) {
  const m = new T.MeshBasicMaterial(o); made.add(m);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { sT: SEA.t, sC: x.dry ? { value: 0 } : SEA.caus, sL: SEA.lit, sD: SEA.dim, sS: SEA.sun });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 sW, sN;' + (x.wob ? 'uniform float sT; attribute float phase;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (x.wob || '')).replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
    { vec4 w = vec4( transformed, 1.0 ); vec3 n = normal;
    #ifdef USE_SKINNING
      n = objectNormal;
    #endif
    #ifdef USE_INSTANCING
      w = instanceMatrix * w; n = mat3( instanceMatrix ) * n;
    #endif
      sW = ( modelMatrix * w ).xyz; sN = mat3( modelMatrix ) * n; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + CAUS).replace('#include <color_fragment>', /* glsl */`#include <color_fragment>${x.key ? '\nif ( max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) < 0.035 ) discard;' : ''}
    { vec3 n = normalize( sN ); if ( ! gl_FrontFacing ) n = - n; float k = dot( n, sS ) * 0.5 + 0.5; k = k * k * ( 1.5 - 0.5 * k ); vec3 l = mix( sD, sL, k ); float up = smoothstep( 0.15, 0.8, n.y ), d = distance( sW, cameraPosition );
      if ( sC > 0.0 && up > 0.0 && d < 46.0 ) l += vec3( 0.42, 0.5, 0.42 ) * caustic( sW.xz * 0.62 + sW.y * 0.2 ) * up * sC * smoothstep( 46.0, 18.0, d ); ${x.rim ? 'l += vec3( 0.5, 0.75, 0.9 ) * pow( 1.0 - abs( dot( n, normalize( cameraPosition - sW ) ) ), 2.5 ) * ' + x.rim.toFixed(2) + ';' : ''} diffuseColor.rgb *= l; }`);
  };
  m.customProgramCacheKey = () => 'sea' + (x.key ? 'k' : '') + (x.wob ? 'w' + x.wob.length : '') + (x.rim ? 'r' + x.rim : '');
  return m;
}
// everything that came from a file gets the sea light; its own picture and colours stay
// a few plants and fences in the town file have a black picture background that is meant to be see-through, and a few panes have no picture at all
const CUT = /_b_(20|51|71|83|93|94)$/, PLAIN = [0xb9cdd8, 0x9fe0ea];
export function repaint(root) { const map = new Map(); root.traverse(o => { if (!o.isMesh) return; const m = o.material; let n = map.get(m); if (!n) { const bare = !m.map && m.name === 'Merged_materials', cut = CUT.test(m.name); map.set(m, n = toon({ map: m.map, color: bare ? new T.Color(PLAIN[m.vertexColors ? 0 : 1]) : m.color, vertexColors: m.vertexColors, side: cut ? T.DoubleSide : m.side, transparent: m.transparent, opacity: m.opacity, depthWrite: !m.transparent }, { key: cut })); n.name = m.name; m.dispose(); } o.material = n; o.castShadow = o.receiveShadow = false; }); return root; }

/* ---------- the water above and all around ---------- */
export function makeDome() {
  const g = new T.Group(), sky = new T.Mesh(new T.SphereGeometry(10, 24, 16), new T.ShaderMaterial({ uniforms: { t: SEA.t, a: { value: TOP }, b: { value: FOG }, c: { value: DEEP } }, side: T.BackSide, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1. ); gl_Position = p.xyww; gl_Position.z *= .99999; }',
    fragmentShader: `varying vec3 d; uniform float t; uniform vec3 a, b, c; void main(){ vec3 v = normalize( d ); float u = max( v.y, 0. ); vec3 o = mix( b, a, smoothstep( .08, .95, u ) ); if ( v.y > .12 ) { vec2 p = v.xz / v.y * 2.2; float r = sin( p.x * 1.3 + sin( p.y * 1.1 + t * .5 ) * 1.4 + t * .3 ) * sin( p.y * 1.5 + sin( p.x * .9 - t * .4 ) * 1.2 ); o += vec3( .3, .42, .36 ) * smoothstep( .55, 1., r ) * smoothstep( .12, .6, v.y ); } o = mix( o, c, smoothstep( 0., -.35, v.y ) ); gl_FragColor = vec4( o, 1. ); }` }));
  sky.frustumCulled = false; sky.renderOrder = -10; g.add(sky);
  // shafts of light that lean with the sun and breathe
  const N = QUAL.low ? 7 : 14, q = new T.PlaneGeometry(1, 1); q.translate(0, .5, 0); const s = new T.InstancedMesh(q, new T.ShaderMaterial({ uniforms: { t: SEA.t }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, vertexShader: 'varying vec2 u; varying float f, k; void main(){ u = uv; vec4 o = modelMatrix * instanceMatrix * vec4( 0., 0., 0., 1. ); f = fract( o.x * .137 + o.z * .071 ); vec3 r = normalize( cross( vec3( 0., 1., 0. ), cameraPosition - o.xyz ) ); vec3 p = o.xyz + r * position.x * ( 2.2 + f * 3. ) + vec3( .35, 1., .3 ) * position.y * 26.; k = smoothstep( 5., 14., distance( o.xz, cameraPosition.xz ) ) * smoothstep( 60., 34., distance( o.xz, cameraPosition.xz ) ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. ); }', fragmentShader: 'varying vec2 u; varying float f, k; uniform float t; void main(){ float a = smoothstep( 0., .5, u.x ) * smoothstep( 1., .5, u.x ) * smoothstep( 0., .25, u.y ) * smoothstep( 1., .4, u.y ) * ( .55 + .45 * sin( t * ( .3 + f * .5 ) + f * 40. ) ) * k; gl_FragColor = vec4( vec3( .55, .95, .9 ) * a * .16, 1. ); }' }), N), m = new T.Matrix4(); s.frustumCulled = false; s.renderOrder = 4; g.add(s);
  const at = Array.from({ length: N }, () => [R() * 90, R() * 90]); g.userData.update = (x, z, on) => { s.visible = on; if (!on) return; at.forEach(([a, b], i) => { const w = (v, c) => v + Math.round((c - v) / 90) * 90; m.makeTranslation(w(a, x), -3, w(b, z)); s.setMatrixAt(i, m); }); s.instanceMatrix.needsUpdate = true; };
  return g;
}

/* ---------- bubbles: a drifting field around the camera, and trails that anyone can leave ---------- */
const BF = 'varying float a; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = length( p ); if ( r > 1. ) discard; float e = smoothstep( .62, .95, r ) * smoothstep( 1., .93, r ), h = smoothstep( .3, .05, length( p - vec2( -.38, -.4 ) ) ) + .4 * smoothstep( .2, .04, length( p - vec2( .4, .42 ) ) ); vec3 c = mix( vec3( .75, .97, 1. ), vec3( 1., .82, .93 ), p.y * .5 + .5 ); gl_FragColor = vec4( c * ( 1. + h ), a * ( .1 + e * .75 + h ) ); }', MAXB = QUAL.low ? 220 : 420;
export function makeBubbles() {
  const g = new T.Group(), px = { value: 400 }, n = QUAL.low ? 90 : 220, fg = new T.BufferGeometry(), fp = new Float32Array(n * 3), fs = new Float32Array(n); for (let i = 0; i < n; i++) { fp.set([R() * 40, R() * 16, R() * 40], i * 3); fs[i] = .02 + R() ** 3 * .13; } fg.setAttribute('position', new T.BufferAttribute(fp, 3)); fg.setAttribute('s', new T.BufferAttribute(fs, 1));
  const field = new T.Points(fg, new T.ShaderMaterial({ uniforms: { t: SEA.t, px }, transparent: true, depthWrite: false, vertexShader: 'attribute float s; uniform float t, px; varying float a; void main(){ vec3 p = position; p.y += t * ( .35 + s * 5. ); p.x += sin( t * 1.1 + position.z * 3. ) * .25; vec3 o = cameraPosition - vec3( 20., 6., 20. ); p = o + mod( p - o, vec3( 40., 16., 40. ) ); vec4 v = viewMatrix * vec4( p, 1. ); float d = -v.z; a = smoothstep( 20., 11., d ) * smoothstep( .6, 2., d ) * .8; gl_Position = projectionMatrix * v; gl_PointSize = min( px * s * 2. / max( d, .1 ), 90. ); }', fragmentShader: BF })); field.frustumCulled = false; field.renderOrder = 5; g.add(field);
  const tg = new T.BufferGeometry(), tp = new Float32Array(MAXB * 3), ts = new Float32Array(MAXB), pa = new T.BufferAttribute(tp, 3).setUsage(T.DynamicDrawUsage), sa = new T.BufferAttribute(ts, 1).setUsage(T.DynamicDrawUsage), P = Array.from({ length: MAXB }, () => ({ t: 0 })); let k = 0; tg.setAttribute('position', pa); tg.setAttribute('s', sa);
  const trail = new T.Points(tg, new T.ShaderMaterial({ uniforms: { px }, transparent: true, depthWrite: false, vertexShader: 'attribute float s; uniform float px; varying float a; void main(){ vec4 v = viewMatrix * vec4( position, 1. ); a = s > 0. ? .9 : 0.; gl_Position = projectionMatrix * v; gl_PointSize = s > 0. ? min( px * s * 2. / max( -v.z, .1 ), 160. ) : 0.; }', fragmentShader: BF })); trail.frustumCulled = false; trail.renderOrder = 5; g.add(trail);
  return { g, add(x, y, z, r = .03, up = .7, life = 2.6, vx = 0, vz = 0) { const q = P[k = (k + 1) % MAXB]; q.x = x; q.y = y; q.z = z; q.r = r; q.u = up; q.t = q.L = life; q.vx = vx; q.vz = vz; q.w = R() * 6; },
    burst(x, y, z, n = 14, s = .4) { for (let i = 0; i < n; i++) this.add(x + (R() - .5) * s, y + (R() - .5) * s, z + (R() - .5) * s, .02 + R() * .05, .5 + R() * 1.1, 1.4 + R() * 1.8, (R() - .5) * .8, (R() - .5) * .8); },
    update(dt, dry) { field.visible = !dry; px.value = gfx.res ? gfx.res.y / (2 * Math.tan(camera.fov * PI / 360)) : 400; for (let i = 0; i < MAXB; i++) { const q = P[i]; if (q.t <= 0) { ts[i] = 0; continue; } q.t -= dt; q.y += q.u * dt; q.x += (q.vx + Math.sin(q.w + q.t * 5) * .16) * dt; q.z += (q.vz + Math.cos(q.w + q.t * 4) * .16) * dt; q.vx *= 1 - dt * 1.5; q.vz *= 1 - dt * 1.5; tp[i * 3] = q.x; tp[i * 3 + 1] = q.y; tp[i * 3 + 2] = q.z; ts[i] = q.r * Math.min(1, (q.L - q.t) * 6 + .3) * Math.min(1, q.t * 4); } pa.needsUpdate = sa.needsUpdate = true; } };
}

/* ---------- air helmet: a round pane of glass on a rope collar with little pearls ---------- */
let hg = null; const v0 = new T.Vector3();
export function helmet(r = .2, tint = 0xffa48c) {
  hg ??= { glass: new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: SEA.t }, vertexShader: 'varying vec3 n, v, o; void main(){ o = position; vec4 p = modelViewMatrix * vec4( position, 1. ); n = normalize( normalMatrix * normal ); v = normalize( -p.xyz ); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 n, v, o; uniform float t; void main(){ vec3 N = normalize( n ); float f = pow( 1. - max( dot( N, normalize( v ) ), 0. ), 2.6 ); vec3 h = normalize( v + vec3( -.45, .75, .5 ) ); float s = pow( max( dot( N, h ), 0. ), 90. ) * 1.6 + smoothstep( .965, .985, dot( N, normalize( vec3( -.55, .5, .67 ) ) ) ) * .55; vec3 c = mix( vec3( .62, .95, 1. ), vec3( 1., .86, .97 ), .5 + .5 * sin( o.y * 16. + t * .7 ) ); gl_FragColor = vec4( c * ( .85 + s ), clamp( .05 + f * .62 + s, 0., .95 ) ); }' }), rope: toon({ color: 0xfff2dc }), pearl: toon({ color: 0xffffff }, { rim: .5 }) };
  const g = new T.Group(), ball = new T.Mesh(new T.SphereGeometry(r, 32, 22, 0, 2 * PI, 0, PI * .8), hg.glass), y = Math.cos(PI * .8) * r, cr = Math.sin(PI * .8) * r; ball.renderOrder = 6; g.add(ball);
  for (let i = 0; i < 2; i++) { const c = new T.Mesh(new T.TorusGeometry(cr * 1.03, r * .055, 8, 30), i ? toonOnce(tint) : hg.rope); c.rotation.x = PI / 2; c.position.y = y - i * r * .09; g.add(c); } for (let i = 0; i < 5; i++) { const p = new T.Mesh(new T.SphereGeometry(r * .055, 10, 8), hg.pearl), a = (i - 2) * .42; p.position.set(Math.sin(a) * cr * 1.1, y - r * .04, Math.cos(a) * cr * 1.1); g.add(p); } g.userData.r = r; return g;
}
const tints = {}; const toonOnce = c => tints[c] ??= toon({ color: c });

/* ---------- lantern jellies: striped paper-lantern bells with ribbon arms ---------- */
export function jellies(n) {
  const pts = []; for (let i = 0; i <= 9; i++) { const a = i / 9 * PI * .56; pts.push(new T.Vector2(Math.sin(a) * .34 * (1 + .1 * Math.sin(i * 2.1)), Math.cos(a) * .42)); } const bell = new T.LatheGeometry(pts, 20); { const c = [], p = bell.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), s = Math.sin(a * 5) > 0, e = p.getY(i) < .06; c.push(...(e ? [1, .96, .8] : s ? [1, 1, 1] : [.72, .82, .95])); } bell.setAttribute('color', new T.Float32BufferAttribute(c, 3)); }
  const arms = new T.BufferGeometry(), ap = [], an = [], ac = [], ai = []; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283, x = Math.cos(a) * .17, z = Math.sin(a) * .17, u = -Math.sin(a) * .032, w = Math.cos(a) * .032, L = k % 2 ? .62 : .84; for (let i = 0; i <= 8; i++) { const y = .05 - i / 8 * L, s = 1 - i / 8 * .7, b = ap.length / 3; ap.push(x - u * s, y, z - w * s, x + u * s, y, z + w * s); an.push(Math.cos(a), .4, Math.sin(a), Math.cos(a), .4, Math.sin(a)); ac.push(1, .95 - i * .03, .85, 1, .95 - i * .03, .85); if (i < 8) ai.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } arms.setAttribute('position', new T.Float32BufferAttribute(ap, 3)); arms.setAttribute('normal', new T.Float32BufferAttribute(an, 3)); arms.setAttribute('color', new T.Float32BufferAttribute(ac, 3)); arms.setIndex(ai);
  const wob = 'float pt = sT * 2.6 + phase * 6.283; transformed.xz *= 1. + sin( pt - position.y * 3. ) * .13; transformed.y *= 1. - sin( pt ) * .07; if ( position.y < .04 ) { float d = .04 - position.y; transformed.x += sin( pt * .8 + d * 6. ) * d * .3; transformed.z += cos( pt * .7 + d * 5. ) * d * .3; }', ph = new Float32Array(n).map(() => R()), mk = (g, o) => { g.setAttribute('phase', new T.InstancedBufferAttribute(ph, 1)); const m = new T.InstancedMesh(g, toon({ vertexColors: true, side: T.DoubleSide, ...o }, { wob, rim: 1.2 }), n); m.frustumCulled = false; m.setColorAt(0, new T.Color(1, 1, 1)); return m; }, a = mk(bell, { transparent: true, opacity: .84 }), b = mk(arms, {}); a.renderOrder = 3; const g = new T.Group(); g.add(b, a);
  return { g, color(i, c) { a.setColorAt(i, c); b.setColorAt(i, c); a.instanceColor.needsUpdate = b.instanceColor.needsUpdate = true; }, set(i, m) { a.setMatrixAt(i, m); b.setMatrixAt(i, m); }, done() { a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true; } };
}
// a soft round shadow under everybody
export function shadows(n) { const g = new T.PlaneGeometry(1, 1); g.rotateX(-PI / 2); const m = new T.InstancedMesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1. ); }', fragmentShader: 'varying vec2 u; void main(){ gl_FragColor = vec4( .02, .12, .2, smoothstep( 1., .15, length( u ) ) * .42 ); }' }), n), M = new T.Matrix4(); m.frustumCulled = false; m.renderOrder = 2; m.count = 0; return { m, begin() { m.count = 0; }, add(x, y, z, r) { if (m.count >= n || r <= 0) return; M.makeScale(r * 2, 1, r * 2).setPosition(x, y + .03, z); m.setMatrixAt(m.count++, M); }, end() { m.instanceMatrix.needsUpdate = true; } }; }

/* ---------- the bubble curtain between the worlds ---------- */
let cv = null; const COL = ['#ffb59e', '#8fe3d6', '#fff0c9', '#9fd0ff', '#ffd0e4'];
// covers the screen from below, waits for work(), then lets every bubble float away
export function curtain(work, title) {
  cv ??= Object.assign(document.createElement('canvas'), { id: 'curtain' }); cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:40;touch-action:none'; document.body.append(cv); const k = Math.min(1.5, devicePixelRatio || 1), W = cv.width = innerWidth * k, H = cv.height = innerHeight * k, g = cv.getContext('2d'), S = Math.max(W, H), B = Array.from({ length: 46 }, (_, i) => ({ x: (i * .618 % 1) * W, y: ((i * .377) % 1) * H, r: S * (.05 + R() * .085), d: R() * .45, c: COL[i % 5], w: R() * 6 }));
  let st = 0, t = 0, last = performance.now(), say = title, done; const wait = new Promise(r => { done = r; }), ease = x => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
  const ball = (x, y, r, c, a) => { if (r < 1) return; const q = g.createRadialGradient(x - r * .35, y - r * .4, r * .08, x, y, r); q.addColorStop(0, '#ffffff'); q.addColorStop(.22, c); q.addColorStop(.86, c); q.addColorStop(1, 'rgba(255,255,255,.95)'); g.globalAlpha = a; g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; };
  const draw = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt; g.clearRect(0, 0, W, H); const inn = st === 0 ? t / .95 : 1, out = st === 2 ? t / 1.05 : 0;
    { const y = H * (1 - ease((inn - .15) * 1.25)), y2 = H * (1 - ease(out * 1.3)); g.fillStyle = '#2aa3b8'; g.beginPath(); if (st < 2) { g.moveTo(0, H); g.lineTo(0, y); for (let i = 0; i <= 12; i++) g.lineTo(i / 12 * W, y + (y > 0 ? Math.sin(i * 1.4 + t * 6) * H * .025 : 0)); g.lineTo(W, H); } else { g.moveTo(0, 0); g.lineTo(0, y2); for (let i = 0; i <= 12; i++) g.lineTo(i / 12 * W, y2 + Math.sin(i * 1.4 + t * 6) * H * .025); g.lineTo(W, 0); } g.fill(); }
    for (const b of B) { const a = ease((inn - b.d) / .55), y = b.y + (1 - a) * H * 1.15 - ease((out - b.d * .5) / .75) * H * 1.35 + Math.sin(t * 1.5 + b.w) * S * .006; ball(b.x + Math.sin(t * 1.1 + b.w) * S * .008, y, b.r, b.c, .93); }
    if (st < 2 && inn >= 1 || st === 2 && out < .3) { g.textAlign = 'center'; g.fillStyle = '#0f4a5c'; g.font = `700 ${Math.round(24 * k)}px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif`; const w = g.measureText(say).width + 60 * k; g.fillStyle = 'rgba(255,253,246,.94)'; g.beginPath(); g.roundRect(W / 2 - w / 2, H / 2 - 32 * k, w, 60 * k, 30 * k); g.fill(); g.fillStyle = '#0f4a5c'; g.fillText(say, W / 2, H / 2 + 7 * k); }
    if (st === 0 && t > 1) { st = 1; const slow = setTimeout(() => { say = 'Slow connection, still blowing bubbles'; }, 9000); Promise.resolve().then(() => new Promise(r => setTimeout(r, 40))).then(() => work(s => { say = s; })).then(() => done(null), e => done(e)).finally(() => { clearTimeout(slow); cv.style.pointerEvents = 'none'; st = 2; t = 0; last = performance.now(); }); }
    if (st === 2 && t > 1.15) { cv.remove(); cv.width = cv.height = 1; return; } requestAnimationFrame(draw); };
  requestAnimationFrame(draw); return wait.then(e => { if (e) throw e; });
}
