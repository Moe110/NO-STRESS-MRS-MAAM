// Renderer, sky, cascaded shadows and the post pipeline:
// scene -> volumetrics (god rays + smoke) -> heat haze composite -> velocity -> motion blur -> bloom -> tone map
import * as T from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { CSM } from 'three/addons/csm/CSM.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { U, CASCADES, QUAL } from './materials.js';
import { buildBatches, checkBatches } from './batch.js';

const qs = new URLSearchParams(location.search); let fr = 0;
export const scene = new T.Scene();
export const camera = new T.PerspectiveCamera(50, 1, 0.12, 900);
export const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = T.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.info.autoReset = false;

export const FX = { shadows: 1, reflections: 1, water: 1, godrays: 1, smoke: 1, haze: 1, blur: 0, bloom: 1, pom: 1, flake: 1, leaf: 1, probes: 1, ao: 1 };
if (QUAL.lite) Object.assign(FX, { ao: 0, haze: 0, blur: 0, pom: 0, godrays: 0, reflections: 0 }); // a mirror draws the whole scene a second time: weak chips show the sky and the room instead
else if (QUAL.low) Object.assign(FX, { ao: 0, haze: 0, blur: 0, pom: 0, godrays: 0 }); // phones
const LOW = QUAL.lite;
// real 4x edge smoothing everywhere, except in the light picture on built-in laptop graphics: there it costs more than the whole street, and the last step smooths the edges instead
const MSAA = LOW && QUAL.small && !QUAL.phone ? 0 : 4;
export const gfx = { night: false, dark: false, t: 0, smoke: [], heat: [], waters: [], movers: [], vlights: [], scale: 1, focus: new T.Vector3(), hero: null, frameMs: 16 };

/* ---------- sky + sun ---------- */
const sky = {};
export async function loadSky() {
  // both skies must give reflection maps of one size: the size is part of every shader, and a change at dusk would rebuild them all and freeze the game
  const even = t => { const { width: w, height: h, data: d } = t.image, k = Math.round(2048 / w); if (k < 2) return t; const W = w * k, H = h * k, o = new d.constructor(W * H * 4); for (let y = 0, i = 0; y < H; y++) { const v = Math.max(0, Math.min(h - 1, (y + .5) / k - .5)), y0 = v | 0, y1 = Math.min(h - 1, y0 + 1), fy = v - y0; for (let x = 0; x < W; x++) { const u = (x + .5) / k - .5 + w, x0 = Math.floor(u), fx = u - x0, a = x0 % w, b = (x0 + 1) % w; for (let c = 0; c < 4; c++) { const p = d[(y0 * w + a) * 4 + c], q = d[(y0 * w + b) * 4 + c], r = d[(y1 * w + a) * 4 + c], e = d[(y1 * w + b) * 4 + c]; o[i++] = (p + (q - p) * fx) * (1 - fy) + (r + (e - r) * fx) * fy; } } } const n = new T.DataTexture(o, W, H, t.format, t.type); n.mapping = t.mapping; n.colorSpace = t.colorSpace; n.flipY = t.flipY; n.minFilter = n.magFilter = T.LinearFilter; n.needsUpdate = true; return n; };
  const pm = new T.PMREMGenerator(renderer), L = new RGBELoader().setDataType(T.FloatType);
  const one = async (f, cap) => {
    const t = await L.loadAsync('assets/' + f + '.hdr'); t.mapping = T.EquirectangularReflectionMapping;
    const d = t.image.data, w = t.image.width, h = t.image.height; let best = -1, bi = 0;
    for (let i = 0; i < w * h; i++) { const l = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]; if (l > best) { best = l; bi = i; } }
    // the sun disc is handled by the shadowed directional light, so clamp it out of the image light
    for (let i = 0; i < d.length; i++) if (i % 4 < 3 && d[i] > cap) d[i] = cap;
    const u = (bi % w + .5) / w, v = 1 - (Math.floor(bi / w) + .5) / h, el = (v - .5) * Math.PI, az = (u - .5) * 2 * Math.PI;
    t.needsUpdate = true; const lite = LOW ? skyLite(d, w, h) : null;
    return { bg: t, lite, env: LOW ? null : pm.fromEquirectangular(even(t)).texture, dir: new T.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)) };
  };
  [sky.day, sky.night] = await Promise.all([one('kloofendal_48d_partly_cloudy_puresky', 24), one('qwantani_moonrise_puresky', 6)]);
  // a slightly lower afternoon sun gives longer shadows and better light shafts
  sky.day.dir.y = Math.min(sky.day.dir.y, .56); sky.day.dir.normalize();
  sky.night.dir.y = Math.max(sky.night.dir.y, .5); sky.night.dir.normalize();
}
// the sky for the light version: average light from each direction as four numbers per colour, and a 128 x 64 picture with blurred copies for reflections
function skyLite(d, w, h) {
  const W = 128, H = 64, o = new Uint16Array(W * H * 4), k = w / W, s = Array.from({ length: 4 }, () => new T.Vector3()); let sum = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0, n = 0; for (let j = Math.floor(y * k); j < (y + 1) * k; j++) for (let i = Math.floor(x * k); i < (x + 1) * k; i++) { const q = (j * w + i) * 4; r += d[q]; g += d[q + 1]; b += d[q + 2]; n++; } r /= n; g /= n; b /= n;
    const e = (.5 - (y + .5) / H) * Math.PI, a = ((x + .5) / W - .5) * 2 * Math.PI, c = Math.cos(e), dx = c * Math.cos(a), dy = Math.sin(e), dz = c * Math.sin(a); sum += c; [1, 2 * dx, 2 * dy, 2 * dz].forEach((m, i) => { s[i].x += r * c * m; s[i].y += g * c * m; s[i].z += b * c * m; });
    const p = ((H - 1 - y) * W + x) * 4; o[p] = T.DataUtils.toHalfFloat(r); o[p + 1] = T.DataUtils.toHalfFloat(g); o[p + 2] = T.DataUtils.toHalfFloat(b); o[p + 3] = 15360; }
  const t = new T.DataTexture(o, W, H, T.RGBAFormat, T.HalfFloatType); t.wrapS = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; s.forEach(v => v.multiplyScalar(Math.PI / sum)); return { t, s };
}
const csm = new CSM({ camera, parent: scene, cascades: CASCADES, maxFar: LOW ? 80 : 150, mode: 'practical', shadowMapSize: LOW ? 512 : QUAL.low ? 1024 : 2048, lightDirection: new T.Vector3(-1, -1, -1).normalize(), lightIntensity: 3, lightNear: 1, lightFar: 420, lightMargin: 120, shadowBias: -.00025 });
csm.fade = true; gfx.csm = csm;
csm.lights.forEach((l, i) => { l.shadow.normalBias = [.02, .05, .12][i]; l.shadow.radius = 1.6; });
const hemi = new T.HemisphereLight(0xfff6ea, 0x6b5a7a, .25); scene.add(hemi);
const sunCol = new T.Color(), skyCol = new T.Color(), sunDir = new T.Vector3(0, 1, 0);
gfx.sunDir = sunDir;
gfx.skies = sky; let envNow = null;
// one call describes the whole sky light; sky.js works the values out from the clock and the weather
gfx.setSky = o => { gfx.night = o.night; const S = o.night ? sky.night : sky.day, e = LOW ? S.lite : S.env; if (e !== envNow) { envNow = e; if (LOW) { U.uSky.value = e.t; e.s.forEach((v, i) => U.uSH.value[i].copy(v)); } else scene.environment = e; } scene.environmentIntensity = U.uSkyI.value = o.env; hemi.intensity = o.hemi; hemi.color.copy(o.hemiC); sunDir.copy(o.dir); csm.lightDirection.copy(sunDir).negate(); sunCol.copy(o.col); gfx.sunI = o.I; csm.lights.forEach(l => { l.color.copy(sunCol); l.intensity = o.I; }); skyCol.copy(o.sky); scene.fog ??= new T.Fog(0, 160, 620); scene.fog.color.copy(o.fog); scene.fog.far = o.fogFar; scene.fog.near = o.fogFar * .26; gfx.expo = o.expo; gfx.expoIn = o.expoIn; };

/* ---------- pooled point lights: many virtual lights, five real ones ---------- */
const POOL = Array.from({ length: LOW ? 3 : 5 }, () => { const l = new T.PointLight(0xffffff, 0, 12, 1.4); scene.add(l); return l; });
export function vLight(c, i, d) { const v = { isV: true, color: new T.Color(c), intensity: i, distance: d, position: new T.Vector3(), k: 5 }; gfx.vlights.push(v); return v; }
function updateLights() {
  // pick the closest few without allocating anything
  const f = gfx.focus, dim = (gfx.dark ? 1 : .35) * (gfx.up ? (gfx.indoor ? 1.7 : 1) : gfx.indoor ? .22 : 1); // indoors the bake already holds these lamps
  for (const v of gfx.vlights) { v.used = false; v.q = v.intensity > 0 && (!v.nightOnly || gfx.dark) && (gfx.lvl === undefined || gfx.lvl === (v.position.y > 3.4)) ? v.position.distanceToSquared(f) - v.distance * 6 : 1e9; }
  for (const l of POOL) { let v = null; for (const c of gfx.vlights) if (!c.used && c.q < 1e9 && (!v || c.q < v.q)) v = c; if (!v) { l.intensity = 0; continue; } v.used = true; l.color.copy(v.color); l.position.copy(v.position); l.distance = v.distance; l.intensity = v.intensity * v.k * dim; }
}

/* ---------- fullscreen helpers ---------- */
const fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsQuad = new T.Mesh(new T.BufferGeometry(), null), fsScene = new T.Scene();
fsQuad.geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); fsQuad.frustumCulled = false; fsScene.add(fsQuad);
const FV = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }';
// (never set `precision` on a material: three.js then uses it for every later material that does not set its own, and compiles the whole world twice)
export const fsMat = (uniforms, fragmentShader, x = {}) => new T.ShaderMaterial({ uniforms, vertexShader: FV, fragmentShader: (QUAL.low && !/tDepth|sampler3D/.test(fragmentShader) ? 'precision mediump float;\n' : '') + 'varying vec2 vUv;\n' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...x });
export function pass(mat, target) { fsQuad.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); }
const rt = (type = T.HalfFloatType, o = {}) => new T.WebGLRenderTarget(4, 4, { type, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });

const rtScene = rt(T.HalfFloatType, { depthBuffer: true, samples: MSAA }); rtScene.depthTexture = new T.DepthTexture(4, 4, T.FloatType);
if (LOW) { rtScene.texture.format = T.RGBFormat; rtScene.texture.internalFormat = 'R11F_G11F_B10F'; } // half the memory traffic, and nothing reads its alpha

const rtAO = rt(), rtAO2 = rt(), rtVol = rt(), rtA = rt(), rtB = rt(), rtObjVel = rt(T.HalfFloatType, { depthBuffer: true, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), rtVel = rt(T.HalfFloatType, { minFilter: T.NearestFilter, magFilter: T.NearestFilter }), rtTile = rt(T.HalfFloatType, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
const bloom = new UnrealBloomPass(new T.Vector2(4, 4), .22, .55, 1.6);
// nearest things first: whatever they cover is then never coloured in. Objects made of many joined parts have no single place, so their bounding sphere is measured
{ const c = new T.Vector3(), dist = o => { if (o._sf === fr) return o._sd; o._sf = fr; const g = o.geometry, s = !o.isInstancedMesh && !o.isSkinnedMesh && (g.boundingSphere || (g.computeBoundingSphere(), g.boundingSphere)); let d; if (!s) d = o.isSkinnedMesh ? 0 : 40; else { const r = s.radius * o.matrixWorld.getMaxScaleOnAxis(); d = r > 40 ? 90 + r : Math.max(0, c.copy(s.center).applyMatrix4(o.matrixWorld).distanceTo(camera.position) - r); } return o._sd = d < 6 ? 0 : d < 14 ? 1 : d < 30 ? 2 : d < 60 ? 3 : 4 + (d > 90); };
  if (LOW) renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || dist(a.object) - dist(b.object) || a.material.id - b.material.id || a.z - b.z || a.id - b.id); }

/* ---------- volumetrics: shadow-mapped god rays + raymarched smoke/fire ---------- */
const NS = 6;
const noise3 = (() => { // tileable value noise, two octaves baked in
  const N = 32, d = new Uint8Array(N ** 3), g = {}; let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const c of [4, 8, 16]) g[c] = Float32Array.from({ length: c ** 3 }, rnd);
  const sm = x => x * x * (3 - 2 * x), at = (c, x, y, z) => g[c][(x % c) + c * ((y % c) + c * (z % c))];
  const nz = (c, x, y, z) => { x *= c; y *= c; z *= c; const i = x | 0, j = y | 0, k = z | 0, u = sm(x - i), v = sm(y - j), w = sm(z - k), l = (a, b, t) => a + (b - a) * t;
    return l(l(l(at(c, i, j, k), at(c, i + 1, j, k), u), l(at(c, i, j + 1, k), at(c, i + 1, j + 1, k), u), v), l(l(at(c, i, j, k + 1), at(c, i + 1, j, k + 1), u), l(at(c, i, j + 1, k + 1), at(c, i + 1, j + 1, k + 1), u), v), w); };
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) d[i] = 255 * (.55 * nz(4, x / N, y / N, z / N) + .3 * nz(8, x / N, y / N, z / N) + .15 * nz(16, x / N, y / N, z / N));
  const t = new T.Data3DTexture(d, N, N, N); t.format = T.RedFormat; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
})();
const V4 = n => Array.from({ length: n }, () => new T.Vector4());
const blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
const RECON = 'uniform sampler2D tDepth; uniform mat4 iVP; vec3 wpos( vec2 uv ){ vec4 p = iVP * vec4( uv * 2. - 1., texture2D( tDepth, uv ).x * 2. - 1., 1. ); return p.xyz / p.w; }\n';
const iVP = { value: new T.Matrix4() }, tDepth = { value: rtScene.depthTexture }, camP = { value: new T.Vector3() }, time = { value: 0 };
gfx.uTime = time;
const volM = fsMat({
  tDepth, iVP, cam: camP, time, sm0: { value: blank }, sm1: { value: blank }, sm2: { value: blank }, sM: { value: Array.from({ length: 3 }, () => new T.Matrix4()) },
  sunDir: { value: sunDir }, sunCol: { value: sunCol }, skyCol: { value: skyCol }, rays: { value: 1 }, sunI: { value: 1 }, nz: { value: noise3 }, sP: { value: V4(NS) }, sQ: { value: V4(NS) }, sN: { value: 0 }, frame: { value: 0 },
}, RECON + /* glsl */`
#include <packing>
precision highp sampler3D;
uniform vec3 cam, sunDir, sunCol, skyCol; uniform float time, rays, sunI, frame; uniform sampler2D sm0, sm1, sm2; uniform mat4 sM[3];
uniform sampler3D nz; uniform vec4 sP[${NS}], sQ[${NS}]; uniform int sN;
bool inside( vec3 c ){ return all( greaterThan( c, vec3( .004 ) ) ) && all( lessThan( c, vec3( .996 ) ) ); }
float sun( vec3 p ){
  float l = 1.; vec3 c = ( sM[0] * vec4( p, 1. ) ).xyz, d = ( sM[1] * vec4( p, 1. ) ).xyz, e = ( sM[2] * vec4( p, 1. ) ).xyz;
  if ( inside( c ) ) l = step( c.z - .0006, unpackRGBAToDepth( textureLod( sm0, c.xy, 0. ) ) );
  else if ( inside( d ) ) l = step( d.z - .001, unpackRGBAToDepth( textureLod( sm1, d.xy, 0. ) ) );
  else if ( inside( e ) ) l = step( e.z - .0015, unpackRGBAToDepth( textureLod( sm2, e.xy, 0. ) ) );
  return l;
}
float hg( float c, float g ){ return ( 1. - g * g ) / ( 12.566 * pow( 1. + g * g - 2. * g * c, 1.5 ) ); }
float smokeD( vec3 p, vec4 P, vec4 Q ){
  vec3 q = p - P.xyz; float h = q.y / Q.x; if ( h < 0. || h > 1. ) return 0.;
  q.xz -= vec2( .55, .25 ) * h * h * Q.x * .7;
  float r = P.w * ( 1. + h * 5. ), e = length( q.xz ) / r; if ( e > 1. ) return 0.;
  vec3 s = q / ( P.w * 9. ) + vec3( 0., - time * .22 / max( P.w, .12 ) * .35, Q.w );
  float n = texture( nz, s ).r * .65 + texture( nz, s * 2.7 + .3 ).r * .35;
  return Q.y * smoothstep( .3 + h * .25, .72, n + ( 1. - e ) * .38 ) * ( 1. - h ) * smoothstep( 0., .03, h );
}
void main(){
  vec3 wp = wpos( vUv ), rd = wp - cam; float dist = length( rd ); rd /= dist;
  float dn = fract( 52.9829189 * fract( dot( gl_FragCoord.xy + frame * 5.588, vec2( .06711056, .00583715 ) ) ) );
  vec3 L = vec3( 0. ); float Tr = 1.;
  float mu = dot( rd, sunDir );
  if ( rays > 0. ) {
    float far = min( dist, 110. ), n = 26., ds = far / n, dens = .005 * rays;
    float ph = hg( mu, .72 ) * 1.5 + .04;
    for ( float i = 0.; i < n; i ++ ) {
      vec3 p = cam + rd * ( i + dn ) * ds; bool ih = abs( p.x ) < 46.2 && p.z > - 7.2 && p.z < 14. && p.y < 3. || abs( p.x ) < 22. && p.z > - 13. && p.z < 5. && p.y > 3.7 && p.y < 11.1; float d = ih ? .02 * rays : dens * exp( - max( p.y, 0. ) * .045 );
      L += Tr * d * ds * ( ih ? sun( p ) * sunCol * sunI * ( hg( mu, .45 ) * .9 + .06 ) : sun( p ) * sunCol * sunI * ph + skyCol * .05 ); Tr *= exp( - d * ds );
    }
  }
  for ( int k = 0; k < ${NS}; k ++ ) { if ( k >= sN ) break;
    vec4 P = sP[k], Q = sQ[k]; vec3 c = P.xyz + vec3( .2, .5, .08 ) * Q.x; float R = Q.x * .72;
    vec3 oc = cam - c; float b = dot( oc, rd ), h = b * b - dot( oc, oc ) + R * R; if ( h < 0. ) continue; h = sqrt( h );
    float t0 = max( - b - h, 0. ), t1 = min( - b + h, dist ); if ( t1 <= t0 ) continue;
    float n = 22., ds = ( t1 - t0 ) / n; vec3 sl = vec3( 0. ); float st = 1.;
    for ( float i = 0.; i < n; i ++ ) { vec3 p = cam + rd * ( t0 + ( i + dn ) * ds ); float d = smokeD( p, P, Q );
      if ( d > .002 ) {
        float occ = exp( - 1.6 * ( smokeD( p + sunDir * P.w * .8, P, Q ) + smokeD( p + sunDir * P.w * 2., P, Q ) ) * P.w );
        vec3 li = sunCol * sunI * occ * ( .1 + hg( mu, .4 ) ) * 1.3 + skyCol * .55; float a = 1. - exp( - d * ds );
        vec3 alb = mix( vec3( .82 ), vec3( .5 ), Q.z );
        sl += st * a * li * alb; st *= 1. - a;
      }
      if ( Q.z > .5 ) { // flames at the foot of a fire
        vec3 q = p - P.xyz; float hh = q.y / 1.1; if ( hh > 0. && hh < 1. ) {
          float f = texture( nz, vec3( q.xz * .9, q.y * .55 - time * 1.3 ) ).r, r = length( q.xz ) / ( P.w * 1.5 * ( 1.15 - hh ) );
          float fl = smoothstep( .45, .75, f + ( 1. - r ) * .45 - hh * .3 ) * step( r, 1. );
          sl += st * fl * ds * mix( vec3( 9., 2.2, .35 ), vec3( 14., 8., 2. ), clamp( fl - hh * .7, 0., 1. ) ) * 1.6; } }
    }
    L = L * 1. + Tr * sl; Tr *= st;
  }
  gl_FragColor = vec4( L, Tr );
}`);

/* ---------- composite with heat haze ---------- */
const NH = 4;
const compM = fsMat({ tDepth, iVP, cam: camP, time, tScene: { value: rtScene.texture }, tVol: { value: rtVol.texture }, nz: { value: noise3 }, hP: { value: V4(NH) }, hQ: { value: V4(NH) }, hN: { value: 0 }, VP: { value: new T.Matrix4() }, volOn: { value: 1 }, tAO: { value: rtAO.texture }, aoOn: { value: 1 }, mirage: { value: 1 }, vpx: { value: new T.Vector2() } }, RECON + /* glsl */`
precision highp sampler3D;
uniform vec3 cam; uniform float time, volOn, aoOn, mirage; uniform sampler2D tScene, tVol, tAO; uniform sampler3D nz; uniform vec4 hP[${NH}], hQ[${NH}]; uniform int hN; uniform vec2 vpx;
void main(){
  vec3 wp = wpos( vUv ), rd = wp - cam; float dist = length( rd ); rd /= dist; vec2 off = vec2( 0. );
  for ( int k = 0; k < ${NH}; k ++ ) { if ( k >= hN ) break; vec4 P = hP[k]; float H = hQ[k].x;
    // closest approach of the view ray to the vertical column of hot air
    vec2 o = cam.xz - P.xz, d = rd.xz; float t = - dot( o, d ) / max( dot( d, d ), 1e-4 ); if ( t < 0. || t > dist + .5 ) continue;
    vec3 p = cam + rd * t; float h = ( p.y - P.y ) / H, w = length( p.xz - P.xz ) / ( P.w * ( 1. + h ) ); if ( h < 0. || h > 1. || w > 1. ) continue;
    float a = ( 1. - w ) * ( 1. - h ) * smoothstep( 0., .08, h ) * hQ[k].y;
    vec3 s = vec3( p.x + p.z, p.y * .8 - time * 1.1, time * .12 ) * 1.1;
    off += ( vec2( texture( nz, s ).r, texture( nz, s + .37 ).r ) - .5 ) * a * .05 / max( t * .35, 1. );
  }
  // shimmer over distant sun-baked asphalt
  float m = mirage * smoothstep( 45., 110., dist ) * smoothstep( 1.4, .1, wp.y ) * step( dist, 400. );
  if ( m > 0. ) off.y += ( texture( nz, vec3( vUv.x * 9., vUv.y * 60. - time * .7, time * .2 ) ).r - .5 ) * .0055 * m;
  vec4 c = texture2D( tScene, vUv + off );
  if ( volOn > .5 || aoOn > .5 ) { // depth-aware upsample of the half resolution volumetrics
    vec4 v = vec4( 0. ); float ws = 0., ao = 0.; float dc = dist;
    for ( int x = - 1; x <= 1; x ++ ) for ( int y = - 1; y <= 1; y ++ ) { vec2 u = vUv + vec2( x, y ) * vpx; float dd = length( wpos( u ) - cam ); float w = 1. / ( .02 + abs( dd - dc ) / dc ); v += texture2D( tVol, u ) * w; ao += texture2D( tAO, u ).r * w; ws += w; }
    v /= ws; ao /= ws; if ( aoOn > .5 ) c.rgb *= mix( ao, 1., smoothstep( 1.2, 5., dot( c.rgb, vec3( .3, .6, .1 ) ) ) ); if ( volOn > .5 ) c.rgb = c.rgb * v.a + v.rgb;
  }
  gl_FragColor = vec4( min( c.rgb, vec3( 60. ) ), 1. );
}`);

/* ---------- screen-space ambient occlusion: half resolution, ten spiral taps, depth-aware blur ---------- */
const aoM = fsMat({ tDepth, iVP, cam: camP, px: { value: new T.Vector2() }, pr: { value: 1 } }, RECON + /* glsl */`uniform vec3 cam; uniform vec2 px; uniform float pr;
void main(){ vec3 P = wpos( vUv ); float dist = length( P - cam ); if ( dist > 70. ) { gl_FragColor = vec4( 1. ); return; }
  vec3 a = wpos( vUv + vec2( px.x, 0. ) ) - P, b = P - wpos( vUv - vec2( px.x, 0. ) ), c = wpos( vUv + vec2( 0., px.y ) ) - P, d = P - wpos( vUv - vec2( 0., px.y ) );
  vec3 N = normalize( cross( dot( a, a ) < dot( b, b ) ? a : b, dot( c, c ) < dot( d, d ) ? c : d ) );
  float R = .7, rs = min( R * pr / dist, .22 ), dn = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), o = 0.;
  for ( int i = 0; i < 10; i ++ ) { float t = ( float( i ) + dn ) / 10., an = t * 15.08 + dn * 6.283; vec2 u = vUv + vec2( cos( an ) * px.x / px.y, sin( an ) ) * rs * ( .06 + .94 * t ); if ( u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1. ) continue; vec3 v = wpos( u ) - P; float l = dot( v, v ), f = max( 0., 1. - l / ( R * R ) ); o += f * f * max( 0., dot( v, N ) - .012 - dist * .0012 ) / ( sqrt( l ) + .02 ); }
  gl_FragColor = vec4( pow( clamp( 1. - o * .34, 0., 1. ), 1.35 ), 0., 0., 1. ); }`);
const aoB = fsMat({ tDepth, iVP, cam: camP, t: { value: rtAO2.texture }, px: { value: new T.Vector2() } }, RECON + /* glsl */`uniform vec3 cam; uniform vec2 px; uniform sampler2D t;
void main(){ float dc = length( wpos( vUv ) - cam ), s = 0., w = 0.; for ( int x = - 2; x <= 2; x ++ ) for ( int y = - 2; y <= 2; y ++ ) { vec2 u = vUv + vec2( x, y ) * px; float k = 1. / ( .015 + abs( length( wpos( u ) - cam ) - dc ) / dc ); s += texture2D( t, u ).r * k; w += k; } gl_FragColor = vec4( s / w, 0., 0., 1. ); }`);
const copyM = fsMat({ t: { value: null } }, 'uniform sampler2D t; void main(){ gl_FragColor = texture2D( t, vUv ); }');
gfx.shared = { scene: rtScene.texture, depth: tDepth, iVP, camP };

/* ---------- velocity + per-object motion blur ---------- */
const prevVP = { value: new T.Matrix4() }, curVP = { value: new T.Matrix4() }, velScene = new T.Scene();
velScene.matrixWorldAutoUpdate = false;
function velMat(sk) {
  return new T.ShaderMaterial({
    uniforms: { prevVP, curVP, tDepth, prevM: { value: new T.Matrix4() }, prevBones: { value: null }, res: resU }, defines: sk ? { SK: 1 } : {}, side: T.DoubleSide,
    vertexShader: /* glsl */`#include <common>
    #include <skinning_pars_vertex>
    uniform mat4 prevVP, curVP, prevM; uniform highp sampler2D prevBones; varying vec4 a, b;
    #ifdef SK
    mat4 pb( float i ){ int s = textureSize( prevBones, 0 ).x, j = int( i ) * 4, x = j % s, y = j / s; return mat4( texelFetch( prevBones, ivec2( x, y ), 0 ), texelFetch( prevBones, ivec2( x + 1, y ), 0 ), texelFetch( prevBones, ivec2( x + 2, y ), 0 ), texelFetch( prevBones, ivec2( x + 3, y ), 0 ) ); }
    #endif
    void main(){ vec3 transformed = position; vec3 pp = position;
      #ifdef SK
      #include <skinbase_vertex>
      #include <skinning_vertex>
      vec4 v0 = bindMatrix * vec4( position, 1. ); vec4 s = pb( skinIndex.x ) * v0 * skinWeight.x + pb( skinIndex.y ) * v0 * skinWeight.y + pb( skinIndex.z ) * v0 * skinWeight.z + pb( skinIndex.w ) * v0 * skinWeight.w; pp = ( bindMatrixInverse * s ).xyz;
      #endif
      a = curVP * modelMatrix * vec4( transformed, 1. ); b = prevVP * prevM * vec4( pp, 1. ); gl_Position = a; }`,
    fragmentShader: /* glsl */`uniform sampler2D tDepth; uniform vec2 res; varying vec4 a, b;
    void main(){ if ( gl_FragCoord.z > texture2D( tDepth, gl_FragCoord.xy / res ).x + .0004 ) discard; gl_FragColor = vec4( ( a.xy / a.w - b.xy / b.w ) * .5, 1., 1. ); }`,
  });
}
const resU = { value: new T.Vector2() };
// register a moving object so it gets its own velocity (wheels and limbs included)
export function addMover(root) {
  const m = { root, parts: [], live: false };
  root.traverse(o => {
    if (!o.isMesh || o.material?.transparent) return; let p; const sk = o.isSkinnedMesh, mat = velMat(sk);
    if (sk) { p = new T.SkinnedMesh(o.geometry, mat); p.bindMode = o.bindMode; p.skeleton = o.skeleton; p.bindMatrix.copy(o.bindMatrix); p.bindMatrixInverse.copy(o.bindMatrixInverse); } else p = new T.Mesh(o.geometry, mat);
    p.matrixAutoUpdate = false; p.matrixWorldAutoUpdate = false; p.frustumCulled = false; velScene.add(p); m.parts.push({ o, p, mat, prev: new T.Matrix4(), sk });
  });
  gfx.movers.push(m); return m;
}
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const mp = new T.Vector3();
function moversBefore() {
  for (const m of gfx.movers) {
    mp.setFromMatrixPosition(m.root.matrixWorld); const on = mp.distanceTo(camera.position) < 70 && shown(m.root);
    for (const q of m.parts) {
      const sk = q.sk && q.o.skeleton; q.p.visible = on && m.live && q.o.visible; if (!on) continue;
      if (sk) { q.p.bindMatrixInverse.copy(q.o.bindMatrixInverse); if (!sk.boneTexture) sk.computeBoneTexture(); if (!sk.prevT) { sk.prevT = new T.DataTexture(new Float32Array(sk.boneMatrices.length), sk.boneTexture.image.width, sk.boneTexture.image.height, T.RGBAFormat, T.FloatType); sk.prevT.image.data.set(sk.boneMatrices); sk.prevT.needsUpdate = true; } q.mat.uniforms.prevBones.value = sk.prevT; }
      q.p.matrixWorld.copy(q.o.matrixWorld); q.mat.uniforms.prevM.value.copy(q.prev);
    } m.on = on;
  }
}
function moversAfter() {
  for (const m of gfx.movers) { for (const q of m.parts) { q.prev.copy(q.o.matrixWorld); if (q.sk && m.on && q.o.skeleton.prevT) { q.o.skeleton.prevT.image.data.set(q.o.skeleton.boneMatrices); q.o.skeleton.prevT.needsUpdate = true; } } m.live = m.on; }
}
const velM = fsMat({ tDepth, iVP, prevVP, tObj: { value: rtObjVel.texture } }, RECON + /* glsl */`uniform mat4 prevVP; uniform sampler2D tObj;
void main(){ vec4 o = texture2D( tObj, vUv ); if ( o.z > .5 ) { gl_FragColor = vec4( o.xy, 1., 1. ); return; } vec4 p = prevVP * vec4( wpos( vUv ), 1. ); gl_FragColor = vec4( vUv - ( p.xy / p.w * .5 + .5 ), 0., 1. ); }`);
const TILE = 24;
const tileM = fsMat({ tVel: { value: rtVel.texture }, res: resU }, /* glsl */`uniform sampler2D tVel; uniform vec2 res;
void main(){ vec2 b = floor( gl_FragCoord.xy ) * ${TILE}., m = vec2( 0. ); for ( int x = 0; x < 8; x ++ ) for ( int y = 0; y < 8; y ++ ) { vec2 v = texture2D( tVel, ( b + vec2( x, y ) * ${TILE / 8}. + 1. ) / res ).xy; if ( dot( v, v ) > dot( m, m ) ) m = v; } gl_FragColor = vec4( m, 0., 1. ); }`);
const blurM = fsMat({ tCol: { value: rtA.texture }, tVel: { value: rtVel.texture }, tTile: { value: rtTile.texture }, tDepth, res: resU, tres: { value: new T.Vector2() }, k: { value: 1 }, near: { value: .12 }, far: { value: 900 } }, /* glsl */`
uniform sampler2D tCol, tVel, tTile, tDepth; uniform vec2 res, tres; uniform float k, near, far;
float lin( vec2 u ){ float z = texture2D( tDepth, u ).x * 2. - 1.; return 2. * near * far / ( far + near - z * ( far - near ) ); }
void main(){
  vec2 m = vec2( 0. ), tc = vUv * res / ${TILE}.; for ( int x = - 1; x <= 1; x ++ ) for ( int y = - 1; y <= 1; y ++ ) { vec2 v = texture2D( tTile, ( floor( tc ) + .5 + vec2( x, y ) ) / tres ).xy; if ( dot( v, v ) > dot( m, m ) ) m = v; }
  m *= k; float px = length( m * res ); vec3 c = texture2D( tCol, vUv ).rgb; if ( px < 1. ) { gl_FragColor = vec4( c, 1. ); return; }
  if ( px > 46. ) { m *= 46. / px; px = 46.; }
  float z = lin( vUv ), vc = length( texture2D( tVel, vUv ).xy * k * res ); float w = 1. / max( vc, 1. ); vec3 s = c * w; float dn = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) - .5;
  for ( int i = 0; i < 13; i ++ ) { float t = mix( - 1., 1., ( float( i ) + dn + 1. ) / 14. ) * .5; vec2 u = vUv + m * t; float d = abs( t ) * px; float zi = lin( u ), vi = length( texture2D( tVel, u ).xy * k * res ) * .5;
    float fg = clamp( 1. - ( zi - z ) / ( .03 * z ), 0., 1. ), bg = clamp( 1. - ( z - zi ) / ( .03 * z ), 0., 1. );
    float a = fg * clamp( 1. - d / max( vi, .5 ), 0., 1. ) + bg * clamp( 1. - d / max( vc * .5, .5 ), 0., 1. ) + ( 1. - smoothstep( .95 * vi, 1.05 * vi + .01, d ) ) * ( 1. - smoothstep( .95 * vc * .5, 1.05 * vc * .5 + .01, d ) ) * 2.;
    s += texture2D( tCol, u ).rgb * a; w += a; }
  gl_FragColor = vec4( s / w, 1. ); }`);

const finM = fsMat({ tCol: { value: null }, exposure: { value: .78 }, asp: { value: 1 }, px: { value: new T.Vector2() }, uF: { value: new T.Matrix3() }, uG: { value: new T.Vector4() } }, /* glsl */`uniform sampler2D tCol; uniform float exposure, asp; uniform mat3 uF; uniform vec4 uG; // photo filter: colour matrix; fade, vignette, grain, contrast
vec3 aces( vec3 c ){ c = mat3( .59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777 ) * c; c = ( c * ( c + .0245786 ) - .000090537 ) / ( c * ( .983729 * c + .432951 ) + .238081 ); return clamp( mat3( 1.60475, - .10208, - .00327, - .53108, 1.10813, - .07276, - .07367, - .00605, 1.07602 ) * c, 0., 1. ); }
#if ${MSAA ? 0 : 1}
uniform vec2 px; vec3 at( vec2 o ){ return textureLod( tCol, vUv + o * px, 0. ).rgb; } vec3 tp( vec2 o ){ vec3 c = at( o ); return c / ( 1. + max( c.r, max( c.g, c.b ) ) ); }
// without multisampling edges are smoothed here, along their own direction. Everything that is not an edge is passed on untouched, and costs only the four looks around
vec3 pick( ){ const vec3 L = vec3( .299, .587, .114 ); vec3 m = at( vec2( 0. ) ); vec4 v = vec4( dot( at( vec2( -1., -1. ) ), L ), dot( at( vec2( 1., -1. ) ), L ), dot( at( vec2( -1., 1. ) ), L ), dot( at( vec2( 1., 1. ) ), L ) ); float e = dot( m, L ); v = sqrt( v / ( 1. + v ) ); e = sqrt( e / ( 1. + e ) );
  float lo = min( e, min( min( v.x, v.y ), min( v.z, v.w ) ) ), hi = max( e, max( max( v.x, v.y ), max( v.z, v.w ) ) ); if ( hi - lo < .045 ) return m;
  vec2 r = vec2( v.z + v.w - v.x - v.y, v.x + v.z - v.y - v.w ); float k = 1. / ( min( abs( r.x ), abs( r.y ) ) + max( dot( v, vec4( .03 ) ), .008 ) ); r = clamp( r * k, -6., 6. ); vec3 p = .5 * ( tp( r * -.1667 ) + tp( r * .1667 ) ), q = p * .5 + .25 * ( tp( r * -.5 ) + tp( r * .5 ) ); float l = dot( q, L ); l = sqrt( l ); m = l < lo || l > hi ? p : q;
  return m / max( 1. - max( m.r, max( m.g, m.b ) ), 1e-3 ); }
#else
vec3 pick( ){ return texture2D( tCol, vUv ).rgb; }
#endif
void main(){ vec3 c = aces( pick() * exposure ); c = mix( c * 12.92, 1.055 * pow( c, vec3( 1. / 2.4 ) ) - .055, step( .0031308, c ) ); vec2 q = vUv - .5; c = clamp( uF * c, 0., 1. ); c = mix( c, c * c * ( 3. - 2. * c ), uG.w ); c = uG.x + c * ( 1. - uG.x * 1.3 ); c += ( fract( sin( dot( floor( gl_FragCoord.xy * .7 ), vec2( 39.35, 11.13 ) ) + exposure ) * 43758.5453 ) - .5 ) * uG.z; c *= 1. - dot( q, q ) * ( .32 + uG.y );
  c += ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - .5 ) / 255.; gl_FragColor = vec4( c, 1. ); }`);
gfx.fin = finM;

/* ---------- dynamic cube reflections for the hero car ---------- */
const cubeRT = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: false }); cubeRT.texture.mapping = T.CubeReflectionMapping;
camera.layers.enable(4);
const cube = new T.CubeCamera(.3, 400, cubeRT); cube.coordinateSystem = renderer.coordinateSystem; cube.updateCoordinateSystem(); scene.add(cube);
let face = 0, primed = false, fresh = 7, cubeLit = 0; const cubeAt = new T.Vector3(1e6, 0, 0);
gfx.cubeTex = LOW ? null : cubeRT.texture;
function updateCube() {
  const h = gfx.hero; if (!h || LOW) return; const on = FX.reflections && h.g.visible && h.g.position.distanceTo(camera.position) < 60;
  h.setEnv(FX.reflections && primed ? cubeRT.texture : null); if (!on) return;
  // a parked car keeps its reflections: one of the six sides is renewed now and then, all of them quickly after it has moved or the light has changed
  const lit = gfx.sunI + sunDir.x * 9 + (gfx.night ? 50 : 0); if (h.g.position.distanceToSquared(cubeAt) > .01 || Math.abs(lit - cubeLit) > .12) { cubeAt.copy(h.g.position); cubeLit = lit; fresh = 7; } if (primed && fresh <= 0 && fr % 20) return; if (primed && fr & 1) return; fresh--;
  cube.position.copy(h.g.position); cube.position.y += .95; cube.updateMatrixWorld(true); h.g.visible = false; gfx.waters.forEach(w => w.mesh.visible = false);
  for (let n = primed ? 1 : 6; n--;) { renderer.setRenderTarget(cubeRT, face); renderer.clear(); renderer.render(scene, cube.children[face]); face = (face + 1) % 6; if (face === 0) { primed = true; cubeRT.texture.needsPMREMUpdate = true; } }
  h.g.visible = true; gfx.waters.forEach(w => w.mesh.visible = true);
}

/* ---------- sizing + adaptive resolution ---------- */
let W = 1, H = 1;
export function resize() {
  // always at least one drawn pixel for every pixel of the page: a slow device gives up effects and distance (below), never sharpness
  const box = renderer.domElement.parentElement, cw = box?.clientWidth || innerWidth, ch = box?.clientHeight || innerHeight, pr = gfx.scale = Math.max(1, Math.min(devicePixelRatio || 1, 1.5)), nw = Math.max(2, Math.floor(cw * pr)), nh = Math.max(2, Math.floor(ch * pr)); if (nw === W && nh === H) return;
  if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr); renderer.setSize(cw, ch, false); W = nw; H = nh;
  [rtScene, rtA, rtB, rtObjVel, rtVel].forEach(r => r.setSize(W, H)); rtVol.setSize(W >> 1, H >> 1); rtAO.setSize(W >> 1, H >> 1); rtAO2.setSize(W >> 1, H >> 1); aoM.uniforms.px.value.set(2 / W, 2 / H); aoB.uniforms.px.value.set(2 / W, 2 / H); gfx.res = resU.value; rtTile.setSize(Math.ceil(W / TILE), Math.ceil(H / TILE)); bloom.setSize(W, H);
  resU.value.set(W, H); finM.uniforms.px.value.set(1 / W, 1 / H); blurM.uniforms.tres.value.set(rtTile.width, rtTile.height); compM.uniforms.vpx.value.set(1 / rtVol.width, 1 / rtVol.height);
  camera.aspect = cw / ch; camera.updateProjectionMatrix(); csm.updateFrustums();
}
const fixed = qs.has('fixed'); let slow = 0, tier = 0; gfx.auto = true;
// the light picture on a chip that is still too slow: give up one thing at a time
const STEPS = [() => { FX.ao = FX.blur = FX.haze = 0; }, () => { FX.godrays = 0; FX.pom = 0; gfx.lazy = true; }, () => { FX.reflections = 0; }, () => { FX.smoke = FX.bloom = 0; }, () => { gfx.far = .72; }, () => { gfx.far = .55; }];
// thermal guard: a phone that was fast and slowly gets slower is heating up, so ask less of it before it throttles hard
let heat = 0, best = 99, long = 16, warmT = 0; gfx.cool = 0; gfx.cap = 0; gfx.far = 1;
function thermal(ms) { long += (ms - long) * .004; warmT += ms / 1000; if (warmT < 40) return; best = Math.min(best, long); heat = long > best * 1.38 && long > 19 ? heat + ms / 1000 : Math.max(0, heat - ms / 2000); if (heat > 20 && gfx.cool < 2) { gfx.cool++; heat = 0; best = long; warmT = 10; if (tier < STEPS.length) { STEPS[tier++](); gfx.tier = tier; } if (gfx.cool === 2 && !gfx.cap) gfx.cap = 30; } }
// the full picture on a chip that cannot quite keep up: small steps that are hard to see come first, and they are taken back when there is room again.
// how far to draw, then what is switched off; the resolution always stays the same. 'High' in the settings turns this off, 'Light' has its own rule below
const LEVELS = [[1, []], [1, ['haze']], [1, ['haze', 'pom']], [.9, ['haze', 'pom', 'godrays']], [.8, ['haze', 'pom', 'ao', 'godrays']], [.72, ['haze', 'pom', 'ao', 'godrays', 'smoke', 'reflections']]], NORMAL = { ...FX }; let level = 0, busyT = 0, calmT = 0, patience = 12, since = 0; gfx.level = 0; gfx.levels = LEVELS.length - 1;
function setLevel(n) { const old = LEVELS[level][1], [far, no] = LEVELS[n]; for (const k of old) if (!no.includes(k)) FX[k] = NORMAL[k]; for (const k of no) if (!old.includes(k)) { NORMAL[k] = FX[k]; FX[k] = 0; } if (n < level) since = 0; level = gfx.level = n; gfx.far = far; gfx.lazy = n > 1; busyT = calmT = 0; }
let wall = 0, gi = 0, from = 0; const gaps = new Float64Array(11).fill(16), sorted = new Float64Array(11); function balance() { const now = performance.now(), gap = now - wall; wall = now; if (gap > 5000) { busyT = calmT = 0; return; } /* the game's own clock is capped on slow frames, so this one looks at the wall clock, and at the middle one of the last frames: a hitch while something loads says nothing about the chip */ from ||= now + 3000; if (now < from) return; gaps[gi++ % 11] = gap; sorted.set(gaps); sorted.sort(); const m = sorted[5], dt = Math.min(gap / 1000, .5); since += dt; if (m > 19.5) { calmT = 0; busyT += dt; if (busyT > 1.3 && level < gfx.levels) { if (since < 15) patience = Math.min(180, patience * 2); /* that was too much, wait longer before the next try */ setLevel(Math.min(gfx.levels, level + (m > 90 ? 9 : m > 45 ? 3 : m > 28 ? 2 : 1))); } } else { busyT = Math.max(0, busyT - dt * 2); if (level && m < 17.4) { calmT += dt; if (calmT > patience) setLevel(level - 1); } } }
function adapt(ms) {
  if (LOW && !fixed && gfx.auto && !document.hidden) thermal(ms); if (gfx.cap === 30) ms = Math.max(8, ms - 16);
  gfx.frameMs += (ms - gfx.frameMs) * .05; if (fixed || document.hidden) return; if (!LOW) { if (gfx.auto && !QUAL.full && gfx.t > .4) balance(); return; }
  if (gfx.frameMs > 22) { if (++slow > (gfx.frameMs > 60 ? 10 : 24) && gfx.auto && tier < STEPS.length) { slow = 0; STEPS[tier++](); gfx.tier = tier; } } else slow = 0;
}

/* ---------- frame ---------- */
const calmP = new T.Vector3(1e6, 0, 0), calmQ = new T.Quaternion(), calmS = new T.Vector3(); let calmN = 0;
// an object that has not moved keeps its matrix, and so does everything attached to it. Most of the 4,000 things in town never move
T.Object3D.prototype.updateMatrix = function () { const p = this.position, q = this.quaternion, s = this.scale, k = this._still; if (k && k[0] === p.x && k[1] === p.y && k[2] === p.z && k[3] === q.x && k[4] === q.y && k[5] === q.z && k[6] === q.w && k[7] === s.x && k[8] === s.y && k[9] === s.z && this._under === this.parent && this._mat === this.matrix && k[10] === this.matrix.elements[12] && k[11] === this.matrix.elements[0]) return; const n = k || (this._still = new Float64Array(12)); n[0] = p.x; n[1] = p.y; n[2] = p.z; n[3] = q.x; n[4] = q.y; n[5] = q.z; n[6] = q.w; n[7] = s.x; n[8] = s.y; n[9] = s.z; this._under = this.parent; this._mat = this.matrix; this.matrix.compose(p, q, s); n[10] = this.matrix.elements[12]; n[11] = this.matrix.elements[0]; this.matrixWorldNeedsUpdate = true; };
const VP = new T.Matrix4(), v0 = new T.Vector3(), sz = [2, 4, 8]; let first = true, lastFov = 0, eye = 1.15;
const picked = []; const byD = (a, b) => a.d - b.d; const sball = new T.Sphere(), sfr = new T.Frustum(), seen = q => { sfr.setFromProjectionMatrix(VP); sball.center.copy(q.pos); sball.center.y += q.h * .5; sball.radius = q.h * .8; return sfr.intersectsSphere(sball); }; function pickNear(list, n, max) { picked.length = 0; for (const s of list) if (s.on !== false && (s.d = s.pos.distanceTo(camera.position)) < max) picked.push(s); picked.sort(byD); if (picked.length > n) picked.length = n; return picked; }
gfx.render = (dt, now) => {
  fr++; gfx.t += dt; time.value = gfx.t; adapt(dt * 1000); renderer.info.reset();
  if (camera.fov !== lastFov) { lastFov = camera.fov; camera.updateProjectionMatrix(); csm.updateFrustums(); }
  camera.updateMatrixWorld(); updateLights();
  // cascades: nearest every frame, the wide ones alternate
  csm.update(); csm.getExtendedBreaks(U.CSM_cascades.value); U.cameraNear.value = camera.near; U.shadowFar.value = Math.min(camera.far, csm.maxFar);
  // while the view and the sun stand still the two wide shadow maps would come out the same, so they are only renewed now and then for people and cars in the distance
  const calm = camera.position.distanceToSquared(calmP) < 1e-5 && 1 - Math.abs(camera.quaternion.dot(calmQ)) < 1e-7 && sunDir.dot(calmS) > .9999999; if (!calm) { calmP.copy(camera.position); calmQ.copy(camera.quaternion); calmS.copy(sunDir); calmN = 0; } else calmN++;
  csm.lights.forEach((l, i) => { l.castShadow = true; l.shadow.intensity = FX.shadows; l.shadow.autoUpdate = false; if (!first && i && calmN > 8 && (fr + i * 6) % 12) return; if (first || (calmN > 8 && i) || (LOW ? fr % 6 === (i ? 3 : 0) || !i && fr % 3 === 0 : (i === 0 && (!gfx.lazy || fr & 1)) || fr % (gfx.indoor ? 9 : 3) === i)) l.shadow.needsUpdate = true; });
  renderer.shadowMap.needsUpdate = true;
  U.uSunV.value.copy(sunDir).transformDirection(camera.matrixWorldInverse); U.uPom.value = FX.pom; U.uFlake.value = FX.flake; U.uLeaf.value = FX.leaf;
  U.uTime.value = gfx.t; U.uSunW.value.copy(sunDir); U.uSunC.value.copy(sunCol).multiplyScalar(gfx.night ? .6 : gfx.sunI);
  gfx.preRender?.(dt); gfx.pool?.step(dt);

  // where everything stands is worked out once; the mirrors, shadows and reflections of this frame use the same answer
  scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; checkBatches();
  renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(scene, camera);

  VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); iVP.value.copy(VP).invert(); camP.value.copy(camera.position); curVP.value.copy(VP); if (first) prevVP.value.copy(VP);
  // the swimming pool is drawn on top of a copy of the finished frame so it can refract and absorb it
  let base = rtScene; if (gfx.pool?.visible) { copyM.uniforms.t.value = rtScene.texture; pass(copyM, rtB); gfx.pool.draw(rtB); base = rtB; } compM.uniforms.tScene.value = base.texture;
  if (FX.ao) { aoM.uniforms.pr.value = .5 / Math.tan(camera.fov * Math.PI / 360); pass(aoM, rtAO2); pass(aoB, rtAO); } compM.uniforms.aoOn.value = FX.ao ? 1 : 0;
  const puffs = FX.smoke ? pickNear(gfx.smoke, LOW ? 2 : NS, LOW ? 45 : 130) : []; let vol = FX.godrays || puffs.length > 0; if (LOW && vol) { vol = false; for (const q of puffs) if (seen(q)) vol = true; }
  if (vol) {
    const u = volM.uniforms; csm.lights.forEach((l, i) => { if (l.shadow.map) u['sm' + i].value = l.shadow.map.texture; u.sM.value[i].copy(l.shadow.matrix); });
    u.rays.value = FX.godrays ? 1 : 0; u.sunI.value = gfx.night ? .5 : gfx.sunI * .91; u.frame.value = 0;
    const s = puffs; s.sort((a, b) => b.d - a.d); u.sN.value = s.length; s.forEach((q, i) => { u.sP.value[i].set(q.pos.x, q.pos.y, q.pos.z, q.r); u.sQ.value[i].set(q.h, q.dens, q.fire ? 1 : 0, q.phase || 0); });
    pass(volM, rtVol);
  }
  let src = rtA; if (LOW && !vol && !FX.haze) src = base; else { const u = compM.uniforms, h = FX.haze ? pickNear(gfx.heat, NH, 60) : []; u.hN.value = h.length; h.forEach((q, i) => { u.hP.value[i].set(q.pos.x, q.pos.y, q.pos.z, q.r); u.hQ.value[i].set(q.h, q.k, 0, 0); }); u.volOn.value = vol ? 1 : 0; u.mirage.value = FX.haze && !gfx.night && U.uRain.value < .1 ? 1 : 0; pass(compM, rtA); }
  if (FX.blur) {
    moversBefore(); renderer.setRenderTarget(rtObjVel); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(velScene, camera);
    pass(velM, rtVel); pass(tileM, rtTile); blurM.uniforms.k.value = .55 * Math.min(2, (1 / 60) / Math.max(dt, .004)) ; pass(blurM, rtB); src = rtB;
  }
  moversAfter(); prevVP.value.copy(VP);
  if (FX.bloom) { bloom.render(renderer, null, src, dt, false); }
  finM.uniforms.tCol.value = src.texture; eye += ((gfx.indoor ? gfx.expoIn : gfx.expo) - eye) * (first ? 1 : 1 - Math.exp(-dt * 2.2)); finM.uniforms.exposure.value = eye; pass(finM, null);
  gfx.probe?.(); updateCube(); gfx.postRender?.(dt); renderer.setRenderTarget(null); scene.matrixWorldAutoUpdate = true; first = false;
};
gfx.resetHistory = () => { first = true; };
gfx.programs = () => renderer.info.programs.map(p => p.name + '|' + p.cacheKey);
// hand every shader to the driver at once so it can compile them on several threads
// a material shared by single objects and repeated ones makes three.js look its shader up again on every change between them: the repeated ones get a twin
function twins() {
  const by = new Map(), made = new Map(); scene.traverse(o => { const m = o.material; if (m?.isMeshStandardMaterial) (by.get(m) || by.set(m, []).get(m)).push(o); });
  for (const [m, l] of by) { if (m.transparent || m.emissive?.getHex() || l.some(o => o.userData.dyn)) continue; const kind = o => (o.isInstancedMesh ? o.instanceColor ? 2 : 1 : 0), ks = new Set(l.map(kind)); if (ks.size < 2) continue;
    for (const o of l) { const k = kind(o); if (!k) continue; const id = m.uuid + k; let c = made.get(id); if (!c) { c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.forceSinglePass = true; made.set(id, c); } o.material = c; } }
}
// the same for the shadows: three.js draws all of them with one material, so skinned and repeated objects get their own copy (cut-out leaves and hair already have one each)
const shade = [0, 1, 2, 3].map(() => new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }));
for (const C of [T.SkinnedMesh, T.InstancedMesh]) Object.defineProperty(C.prototype, 'customDepthMaterial', { get() { const m = this.material; if (Array.isArray(m) || m.displacementMap || m.alphaTest > 0 && (m.map || m.alphaMap)) return undefined; return shade[this.isInstancedMesh ? this.instanceColor ? 1 : 0 : this.morphTargetInfluences ? 3 : 2]; } });
// shapes that list the three corners of every triangle on their own get an index: corners that are exactly the same are then worked out once instead of up to six times
function share() {
  const seen = new Set(); let was = 0, now = 0; const t0 = performance.now();
  scene.traverse(o => { const g = o.geometry; if (!o.isMesh || o.isSkinnedMesh || !g || seen.has(g)) return; seen.add(g); const L = Object.values(g.attributes), n = g.attributes.position?.count; if (g.index || !n || n < 300 || o.userData.dyn || g.isInstancedBufferGeometry || Object.keys(g.morphAttributes).length || L.some(a => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.isGLBufferAttribute || a.usage !== T.StaticDrawUsage || a.count !== n)) return;
    // compare the raw bits of every value a corner has
    const raw = L.map(a => { const b = a.array, z = a.itemSize; return b.BYTES_PER_ELEMENT === 4 ? [new Uint32Array(b.buffer, b.byteOffset, n * z), z] : [b, z]; }), size = 1 << Math.ceil(Math.log2(n * 2)), table = new Int32Array(size).fill(-1), idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n), keep = new Uint32Array(n); let k = 0;
    for (let i = 0; i < n; i++) { let h = 7; for (const [b, z] of raw) for (let j = i * z, e = j + z; j < e; j++) h = Math.imul(h ^ b[j], 0x5bd1e995) ^ h >>> 15; h = (h ^ h >>> 13) & size - 1;
      for (;; h = h + 1 & size - 1) { const q = table[h]; if (q < 0) { table[h] = k; keep[k] = i; idx[i] = k++; break; } const p = keep[q]; let same = true; for (const [b, z] of raw) { for (let j = 0; same && j < z; j++) same = b[i * z + j] === b[p * z + j]; if (!same) break; } if (same) { idx[i] = q; break; } } }
    was += n; now += k; if (k > n * .85) { now += n - k; return; }
    for (const [name, a] of Object.entries(g.attributes)) { const z = a.itemSize, b = new a.array.constructor(k * z); for (let i = 0; i < k; i++) for (let j = 0; j < z; j++) b[i * z + j] = a.array[keep[i] * z + j]; g.setAttribute(name, new T.BufferAttribute(b, z, a.normalized)); } /* new lists: the old ones may belong to a second shape or be on the chip already */ g.setIndex(new T.BufferAttribute(idx, 1)); });
  gfx.shared.points = [was, now, performance.now() - t0 | 0];
}
gfx.compile = async progress => {
  share(); twins(); if (!qs.has('nobatch')) buildBatches(renderer, scene, camera);
  if (LOW) scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture && m[k].anisotropy > 4) m[k].anisotropy = 4; });
  if (gfx.hero && !LOW) { const hid = scene.children.filter(o => o.visible && !o.isLight); hid.forEach(o => { o.visible = false; }); for (let i = 0; i < 6; i++) { renderer.setRenderTarget(cubeRT, i); renderer.clear(); renderer.render(scene, cube.children[i]); } hid.forEach(o => { o.visible = true; }); primed = true; cubeRT.texture.needsPMREMUpdate = true; gfx.hero.setEnv(cubeRT.texture); }
  const vis = []; scene.traverse(o => { if (!o.visible) { vis.push(o); o.visible = true; } }); csm.lights.forEach(l => { l.castShadow = true; }); renderer.setRenderTarget(rtScene);
  scene.traverse(o => { const m = o.material; if (m && m.transparent && m.side === T.DoubleSide) m.forceSinglePass = true; }); const mats = renderer.compile(scene, camera); vis.forEach(o => { o.visible = false; }); renderer.setRenderTarget(null); const total = mats.size; let left = [...mats];
  for (const t0 = performance.now(); left.length && performance.now() - t0 < 60000;) { await new Promise(r => setTimeout(r, 30)); left = left.filter(m => { const p = renderer.properties.get(m).currentProgram; return p && !p.isReady(); }); progress?.(1 - left.length / total); }
};
// draw everything once, unculled, so all shaders are compiled behind the loading screen
gfx.warm = async () => {
  const back = []; gfx.warming = true; // far parts of the town show themselves for these few frames
  scene.traverse(o => { if (o.isMesh && o.frustumCulled) { back.push(o); o.frustumCulled = false; } });
  const tick = n => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
  await tick(3); gfx.warming = false; back.forEach(o => { o.frustumCulled = true; });
  for (let t0 = performance.now(), t = t0, was = 1e4, good = 0; good < 8 && t - t0 < 2500;) { await tick(1); const n = performance.now(), d = n - t; good = d < 45 || d < was * 1.4 ? good + 1 : 0; was = d; t = n; } // steady, not fast: a slow chip never gets under a fixed limit
  gfx.frameMs = 16; slow = 0;
};
