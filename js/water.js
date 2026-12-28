// Water: a GPU wave-equation ripple simulation plus planar reflections.
// The nearest pool/pond/fountain owns the simulation; others fall back to gentle procedural waves.
import * as T from 'three';
import { gfx, scene, camera, renderer, fsMat, pass, FX } from './gfx.js';
import { QUAL } from './materials.js';

const N = 256, mk = () => new T.WebGLRenderTarget(N, N, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
let a = mk(), b = mk(); const drops = Array.from({ length: 6 }, () => new T.Vector4());
const simM = fsMat({ t: { value: null }, d: { value: drops }, n: { value: 0 }, asp: { value: new T.Vector2(1, 1) }, round: { value: 0 } }, /* glsl */`
uniform sampler2D t; uniform vec4 d[6]; uniform int n; uniform vec2 asp; uniform float round;
void main(){ vec2 e = asp / ${N}.; vec4 c = texture2D( t, vUv );   // r = height, g = velocity
  float av = ( texture2D( t, vUv + vec2( e.x, 0. ) ).r + texture2D( t, vUv - vec2( e.x, 0. ) ).r + texture2D( t, vUv + vec2( 0., e.y ) ).r + texture2D( t, vUv - vec2( 0., e.y ) ).r ) * .25;
  c.g += ( av - c.r ) * 1.7; c.g *= .991; c.r += c.g; c.r *= .9985;
  for ( int i = 0; i < 6; i ++ ) { if ( i >= n ) break; vec2 q = ( vUv - d[i].xy ) / asp; c.r += d[i].w * exp( - dot( q, q ) / ( d[i].z * d[i].z ) ); }
  if ( round > .5 && length( vUv - .5 ) > .495 ) c = vec4( 0. );
  gl_FragColor = vec4( clamp( c.rg, - 1., 1. ), 0., 1. ); }`, { precision: 'highp' });
const reflRT = new T.WebGLRenderTarget(QUAL.lite ? 320 : 640, QUAL.lite ? 200 : 400, { type: T.HalfFloatType }), rcam = new T.PerspectiveCamera(), texM = new T.Matrix4();
let active = null; const queue = [];

export function addWater(o) { // {x,z,y,w,d,round,color,jets}
  const g = o.round ? new T.CircleGeometry(.5, 48) : new T.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.scale(o.w, 1, o.d);
  const m = new T.ShaderMaterial({
    uniforms: { sim: { value: null }, refl: { value: reflRT.texture }, tm: { value: texM }, on: { value: 0 }, ro: { value: 0 }, time: gfx.uTime, col: { value: new T.Color(o.color ?? 0x0b5a6b) }, sky: { value: new T.Color() }, sunDir: { value: gfx.sunDir }, sunI: { value: 1 }, size: { value: new T.Vector2(o.w, o.d) }, light: { value: 1 } },
    vertexShader: 'varying vec3 wp; varying vec2 vUv; void main(){ vUv = uv; wp = ( modelMatrix * vec4( position, 1. ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( wp, 1. ); }',
    fragmentShader: /* glsl */`uniform sampler2D sim, refl; uniform mat4 tm; uniform float on, ro, time, sunI, light; uniform vec3 col, sky, sunDir; uniform vec2 size; varying vec3 wp; varying vec2 vUv;
    float H( vec2 p ){ return sin( p.x * 1.7 + time * 1.1 ) * .5 + sin( p.y * 2.3 - time * 1.4 + p.x ) * .35 + sin( dot( p, vec2( 3.1, 2.2 ) ) + time * 2. ) * .2; }
    void main(){ vec2 e = vec2( 1. / ${N}. ); vec2 g = vec2( H( wp.xz + vec2( .05, 0. ) ) - H( wp.xz ), H( wp.xz + vec2( 0., .05 ) ) - H( wp.xz ) ) * .16; float hgt = 0., cau = 0.;
      if ( on > .5 ) { float l = texture2D( sim, vUv - vec2( e.x, 0. ) ).r, r = texture2D( sim, vUv + vec2( e.x, 0. ) ).r, d = texture2D( sim, vUv - vec2( 0., e.y ) ).r, u = texture2D( sim, vUv + vec2( 0., e.y ) ).r; hgt = texture2D( sim, vUv ).r;
        g += vec2( ( r - l ) / ( 2. * size.x / ${N}. ), - ( u - d ) / ( 2. * size.y / ${N}. ) ) * .55; cau = ( l + r + u + d - 4. * hgt ); }
      vec3 n = normalize( vec3( - g.x, 1., - g.y ) ), V = normalize( cameraPosition - wp ); float f = .02 + .98 * pow( 1. - max( dot( n, V ), 0. ), 5. );
      vec3 R = sky; if ( ro > .5 ) { vec4 q = tm * vec4( wp, 1. ); vec2 u = clamp( q.xy / q.w + n.xz * .09, .002, .998 ); R = texture2D( refl, u ).rgb; }
      vec3 body = col * light * ( .75 + .5 * n.y - .25 ) + col * light * clamp( - cau * 14., 0., 1.6 ); vec3 h = normalize( V + sunDir ); float s = pow( max( dot( n, h ), 0. ), 420. ) * sunI * 5.;
      gl_FragColor = vec4( mix( body, R, clamp( f * 1.25 + .06, 0., 1. ) ) + s, 1. ); }`,
  });
  const mesh = new T.Mesh(g, m); mesh.position.set(o.x, o.y, o.z); mesh.receiveShadow = false; scene.add(mesh); const w = { ...o, mesh, m, r: Math.max(o.w, o.d) / 2, pos: mesh.position }; gfx.waters.push(w); return w;
}
export function splash(x, z, amp = .5, rad = .5) { queue.push([x, z, amp, rad]); }

let acc = 0, lastJet = 0, odd = 0, shownIn = null;
const pl = new T.Plane(), q = new T.Vector4(), cp = new T.Vector4(), v = new T.Vector3(), tgt = new T.Vector3(), rot = new T.Matrix4(), fr = new T.Frustum(), pm = new T.Matrix4(), sph = new T.Sphere();
gfx.preRender = dt => {
  let best = null, bd = 60; for (const w of gfx.waters) { const d = w.pos.distanceTo(gfx.focus) - w.r; if (d < bd) { bd = d; best = w; } }
  if (best !== active) { active = best; for (const r of [a, b]) { renderer.setRenderTarget(r); renderer.setClearColor(0, 0); renderer.clear(); } }
  for (const w of gfx.waters) { const u = w.m.uniforms; u.on.value = +(w === active && !!FX.water); u.sky.value.set(gfx.night ? 0x0c1430 : 0x8fb4d8); u.sunI.value = gfx.night ? .2 : 1; u.light.value = gfx.night ? .12 : 1; if (w !== active) u.ro.value = 0; }
  if (!active || !FX.water) { queue.length = 0; return; }
  if (gfx.t - lastJet > .12) { lastJet = gfx.t; if (active.jets) for (const j of active.jets) queue.push([j[0] + (Math.random() - .5) * .5, j[1] + (Math.random() - .5) * .5, .1, .13]); if (Math.random() < .09) queue.push([active.x + (Math.random() - .5) * active.w * .8, active.z + (Math.random() - .5) * active.d * .8, .22, .14]); }
  const u = simM.uniforms, S = Math.max(active.w, active.d); u.asp.value.set(1, active.w / active.d); u.round.value = active.round ? 1 : 0;
  pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm); sph.set(active.pos, active.r); if (gfx.indoor || active.pos.distanceTo(camera.position) - active.r > 34 || !fr.intersectsSphere(sph)) { queue.length = Math.min(queue.length, 12); return; } // nobody can see these ripples
  acc = Math.min(acc + dt, .05); let inj = true;
  while (acc > 1 / 60) { acc -= 1 / 60; const d = inj ? queue.splice(0, 6) : []; inj = false; u.n.value = d.length; d.forEach((p, i) => drops[i].set((p[0] - active.x) / active.w + .5, .5 - (p[1] - active.z) / active.d, p[3] / active.w, p[2])); u.t.value = a.texture; pass(simM, b); [a, b] = [b, a]; }
  active.m.uniforms.sim.value = a.texture;
};
// render the scene mirrored in the plane y into `target`; `tm` receives the projective texture matrix
// box: [x0, z0, x1, z1] of the water. Only what can be seen in it is drawn, everything beside it is skipped before it costs anything
const zoom = new T.Matrix4(), wp = new T.Vector4();
function part(box, y, target) { let x0 = 1, y0 = 1, x1 = -1, y1 = -1; for (let i = 0; i < 4; i++) { wp.set(box[i & 1 ? 2 : 0], y, box[i & 2 ? 3 : 1], 1).applyMatrix4(rcam.matrixWorldInverse).applyMatrix4(rcam.projectionMatrix); if (wp.w < .2) return false; x0 = Math.min(x0, wp.x / wp.w); x1 = Math.max(x1, wp.x / wp.w); y0 = Math.min(y0, wp.y / wp.w); y1 = Math.max(y1, wp.y / wp.w); }
  const W = target.width, H = target.height, m = .2, a = Math.max(0, Math.floor((x0 - m + 1) / 2 * W)), b = Math.min(W, Math.ceil((x1 + m + 1) / 2 * W)), c = Math.max(0, Math.floor((y0 - m + 1) / 2 * H)), d = Math.min(H, Math.ceil((y1 + m + 1) / 2 * H)); if (b - a < 2 || d - c < 2 || (b - a) * (d - c) > W * H * .94) return false;
  const sx = W / (b - a), sy = H / (d - c); zoom.set(sx, 0, 0, sx * (1 - (a + b) / W), 0, sy, 0, sy * (1 - (c + d) / H), 0, 0, 1, 0, 0, 0, 0, 1); target.viewport.set(a, c, b - a, d - c); target.scissor.copy(target.viewport); target.scissorTest = true; return true; }
export function mirror(y, target, tm, far = 400, box) { box ? rcam.layers.disable(4) : rcam.layers.enable(4);
  rot.extractRotation(camera.matrixWorld); v.setFromMatrixPosition(camera.matrixWorld); tgt.set(0, 0, -1).applyMatrix4(rot).add(v); rcam.position.set(v.x, 2 * y - v.y, v.z); tgt.y = 2 * y - tgt.y;
  rcam.up.set(0, 1, 0).applyMatrix4(rot); rcam.up.y *= -1; rcam.lookAt(tgt); rcam.near = camera.near; rcam.far = far; rcam.fov = camera.fov; rcam.aspect = camera.aspect; rcam.updateProjectionMatrix(); rcam.updateMatrixWorld();
  tm.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(rcam.projectionMatrix).multiply(rcam.matrixWorldInverse);
  target.viewport.set(0, 0, target.width, target.height); target.scissorTest = false; const cut = box && part(box, y, target);
  pl.setFromNormalAndCoplanarPoint(v.set(0, 1, 0), tgt.set(0, y, 0)).applyMatrix4(rcam.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const P = rcam.projectionMatrix, e = P.elements; // oblique near plane
  q.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1 - .003; e[14] = cp.w; if (cut) P.premultiply(zoom);
  rcam.projectionMatrixInverse.copy(P).invert(); for (const w of gfx.waters) w.mesh.visible = false; renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, rcam); for (const w of gfx.waters) w.mesh.visible = true;
}
gfx.postRender = () => { // mirror the scene for next frame
  if (!active || !FX.water || !FX.reflections) { if (active) active.m.uniforms.ro.value = 0; return; }
  const y = active.pos.y; if (active.pos.distanceTo(camera.position) - active.r > 30) { active.m.uniforms.ro.value = 0; return; } /* from further away the sky colour does */ pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm); sph.set(active.pos, active.r); if (camera.position.y <= y || !fr.intersectsSphere(sph)) return;
  if (active === shownIn && odd++ % (QUAL.lite ? 6 : gfx.lazy ? 6 : 4)) return; shownIn = active;
  mirror(y, reflRT, texM, 400, [active.x - active.w / 2, active.z - active.d / 2, active.x + active.w / 2, active.z + active.d / 2]); active.m.uniforms.ro.value = 1;
};
