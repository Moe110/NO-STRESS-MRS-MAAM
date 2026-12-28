// How everything in the sea world is lit: one shader family, cheap enough for phones. Sun from above, turquoise depth fog that swallows red first,
// light shafts, moving caustics, rippled sand, and per kind of surface: soft skin, glossy shell, leaves that let the light through, glowing jellies.
import * as T from 'three';
import { QUAL } from './materials.js';

const PI = Math.PI, tex1 = (() => { const t = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })(), vol1 = (() => { const t = new T.Data3DTexture(new Uint8Array([147, 147, 147, 255]), 1, 1, 1); t.format = T.RGBAFormat; t.needsUpdate = true; return t; })();
export const SEA = { t: { value: 0 }, lit: { value: new T.Color(1.34, 1.28, 1.14) }, dim: { value: new T.Color(.5, .7, .84) }, caus: { value: 1 }, sun: { value: new T.Vector3(.35, .86, .36).normalize() }, me: { value: new T.Vector3() }, tex: { value: tex1 },
  shade: { value: tex1 }, area: { value: new T.Vector4(-130, 2870, 1 / 335.16, 1 / 250.32) }, vol: { value: vol1 }, vlo: { value: new T.Vector3() }, vsz: { value: new T.Vector3(1, 1, 1) }, dry: { value: 0 }, dens: { value: .0092 } };
export const FOG = new T.Color(0x1b9cc4), TOP = new T.Color(0x86ecea), DEEP = new T.Color(0x0f5474);

/* ---------- one small picture that feeds almost everything: r, g two patterns of light bent by waves, b soft clouds, a grains and pores ---------- */
export function seaTexture() {
  if (SEA.tex.value !== tex1) return; const N = 256, M = N - 1, d = new Uint8Array(N * N * 4); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, K = 2 * PI / N;
  // light falls through a wavy surface and lands somewhere else: counting where it lands gives the bright net on the sea floor
  const net = (ch, lo, hi, bend) => { const w = Array.from({ length: 14 }, () => { const l = lo + R() * (hi - lo), a = R() * 2 * PI; return [Math.round(Math.cos(a) * l), Math.round(Math.sin(a) * l), R() * 6.28, 1 / l]; }), f = new Float32Array(N * N), S = 2; const gx = w.map(q => Float32Array.from({ length: N * S }, (_, i) => q[0] * K * i / S)), gz = w.map(q => Float32Array.from({ length: N * S }, (_, i) => q[1] * K * i / S + q[2]));
    for (let j = 0; j < N * S; j++) for (let i = 0; i < N * S; i++) { let u = 0, v = 0; for (let k = 0; k < 14; k++) { const q = w[k], c = Math.cos(gx[k][i] + gz[k][j]) * q[3]; u += c * q[0]; v += c * q[1]; } const x = i / S - u * bend, y = j / S - v * bend, X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y; f[(Y & M) * N + (X & M)] += (1 - a) * (1 - b); f[(Y & M) * N + (X + 1 & M)] += a * (1 - b); f[(Y + 1 & M) * N + (X & M)] += (1 - a) * b; f[(Y + 1 & M) * N + (X + 1 & M)] += a * b; }
    for (let i = 0; i < N * N; i++) d[i * 4 + ch] = 255 * Math.min(1, (f[i] / (S * S)) ** .8 / 3.2); };
  net(0, 2, 6, 3.4); net(1, 3, 7, 2.9);
  // clouds: smooth noise in four sizes; pores: many tiny pits
  const val = n => { const g = Float32Array.from({ length: n * n }, R); return (x, y) => { const u = x / N * n, v = y / N * n, i = u | 0, j = v | 0; let a = u - i, b = v - j; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); const q = (p, r) => g[(r % n) * n + p % n]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }; }, o = [4, 8, 16, 32].map(val), fine = val(128), pit = new Float32Array(N * N).fill(1);
  for (let k = 0; k < 620; k++) { const x = R() * N, y = R() * N, r = 2 + R() ** 2 * 6; for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const e = Math.hypot(i, j) / r; if (e < 1) { const q = ((y + j | 0) & M) * N + ((x + i | 0) & M); pit[q] = Math.min(pit[q], .35 + .65 * e * e); } } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = y * N + x; d[q * 4 + 2] = 255 * (o[0](x, y) * .5 + o[1](x, y) * .27 + o[2](x, y) * .15 + o[3](x, y) * .08); d[q * 4 + 3] = 255 * Math.min(1, pit[q] * (.72 + .28 * fine(x, y))); }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = QUAL.low ? 2 : 8; t.needsUpdate = true; SEA.tex.value = t;
}
export function dropTexture() { for (const k of ['tex', 'shade', 'vol']) { const u = SEA[k], d = k === 'vol' ? vol1 : tex1; if (u.value !== d) { u.value.dispose(); u.value = d; } } }

/* ---------- light that was worked out beforehand by tracing rays through each place: a picture of the town from above, and a small box of light per building ---------- */
const VOL = { diner: { lo: [-.6, -.2, -46.4], n: [104, 25, 103], c: .32, cols: 5, k: 2.5 }, house: { lo: [-14, -.2, -15], n: [68, 56, 71], c: .34, cols: 8, k: 1.75 } }; let soft = null;
const pixels = async n => { const r = await fetch('assets/sea/' + n + '.webp'); if (!r.ok) throw new Error(n + ' ' + r.status); const b = await createImageBitmap(await r.blob()), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); b.close(); return g.getImageData(0, 0, c.width, c.height); };
export async function bakedLight(id) {
  SEA.dry.value = 0; const v = VOL[id];
  try { if (v) { const im = await pixels('light_' + id), [nx, ny, nz] = v.n, d = new Uint8Array(nx * ny * nz * 4), S = new Uint32Array(im.data.buffer), D = new Uint32Array(d.buffer); for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { const a = ((k / v.cols | 0) * ny + j) * im.width + (k % v.cols) * nx; D.set(S.subarray(a, a + nx), (k * ny + j) * nx); } const t = new T.Data3DTexture(d, nx, ny, nz); t.format = T.RGBAFormat; t.magFilter = t.minFilter = T.LinearFilter; t.unpackAlignment = 4; t.needsUpdate = true; if (SEA.vol.value !== vol1) SEA.vol.value.dispose(); SEA.vol.value = t; SEA.vlo.value.set(v.lo[0], v.lo[1], v.lo[2] + 3000); SEA.vsz.value.set(1 / (nx * v.c), 1 / (ny * v.c), 1 / (nz * v.c)); SEA.dry.value = v.k; }
    else if (SEA.shade.value === tex1) { const im = soft = await pixels('light_town'), t = new T.DataTexture(new Uint8Array(im.data.buffer), im.width, im.height); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; SEA.shade.value = t; } } catch (e) { console.warn('baked light', e); if (v) SEA.dry.value = 0; } // the place still works without it, only flatter
}
// the same kind of light box, worked out in the game for a room that was built there
export function setVolume(d, nx, ny, nz, lo, c, k) { const t = new T.Data3DTexture(d, nx, ny, nz); t.format = T.RGBAFormat; t.magFilter = t.minFilter = T.LinearFilter; t.unpackAlignment = 4; t.needsUpdate = true; if (SEA.vol.value !== vol1) SEA.vol.value.dispose(); SEA.vol.value = t; SEA.vlo.value.set(lo[0], lo[1], lo[2] + 3000); SEA.vsz.value.set(1 / (nx * c), 1 / (ny * c), 1 / (nz * c)); SEA.dry.value = k; }
// is this spot sand or grass (true) or a road? x, z in the town's own metres
export const softGround = (x, z) => { if (!soft) return true; const i = (x + 130) / 335.16 * soft.width | 0, j = (z + 130) / 250.32 * soft.height | 0; return i >= 0 && j >= 0 && i < soft.width && j < soft.height && soft.data[(j * soft.width + i) * 4 + 2] > 200; };

/* ---------- the shader ---------- */
// sun shafts: beams that all run towards the sun. which beam a line of sight lies in is its turn around the sun's direction, how bright it gets is how much
// water it crosses. the pattern shifts when the camera walks, so the beams stay where they are in the water
const LOW = QUAL.low, lo = (a, b) => (LOW ? a : b); // phones get the short version of each effect
export const SHAFT = /* glsl */`
  float seaShaft( vec3 ro, vec3 rd, float far ) { vec3 a = normalize( cross( sS, vec3( 0.0, 1.0, 0.0 ) ) ), b = cross( sS, a ); vec2 p = vec2( dot( rd, a ), dot( rd, b ) ), o = vec2( dot( ro, a ), dot( ro, b ) ) * 0.011; float r = length( p ); p /= max( r, 0.001 );
    mediump float u = textureLod( sX, p * 0.62 + o + sT * 0.0045, 0.0 ).b, w = ${lo('0.5', 'textureLod( sX, p * 1.45 - o + vec2( sT * 0.007, - sT * 0.005 ), 0.0 ).b')}; mediump float k = smoothstep( 0.5, 0.72, u + ( w - 0.5 ) * 0.55 ); return ( 0.1 + k ) * smoothstep( 0.0, 0.25, r ) * ( 1.0 - exp( - far * 0.034 ) ) * ( 0.3 + 0.9 * smoothstep( - 0.35, 0.95, dot( rd, sS ) ) ) * smoothstep( - 0.55, 0.1, rd.y ); }`;
export const HEAD = /* glsl */`uniform float sT, sC, sDry, sDens; uniform vec3 sL, sD, sS, sFa, sFb, sVl, sVs, sMe; uniform vec4 sAr; uniform sampler2D sX, sM; uniform mediump sampler3D sV;`;
const FRAG = HEAD + /* glsl */`varying vec3 sW, sN, sO; varying float sK;
  mediump float net( vec2 p ) { vec2 w = ${lo('vec2( sin( p.y * 0.4 + sT * 0.3 ), cos( p.x * 0.37 - sT * 0.26 ) ) * 0.045', '( texture2D( sX, p * 0.021 + sT * 0.004 ).bg - 0.5 ) * 0.22')}; return min( texture2D( sX, p * 0.105 + w + vec2( sT * 0.011, sT * 0.007 ) ).r, texture2D( sX, p * 0.088 - w + vec2( - sT * 0.009, sT * 0.0085 ) ).g ); }
  // small bumps from the pores in the picture: the slope of the surface pushes the normal
  mediump float pore; vec3 bump( vec3 n, vec3 p, float k ) { vec3 a = abs( n ); vec2 u; vec3 x, y; if ( a.y > a.x && a.y > a.z ) { u = p.xz; x = vec3( 1, 0, 0 ); y = vec3( 0, 0, 1 ); } else if ( a.x > a.z ) { u = p.zy; x = vec3( 0, 0, 1 ); y = vec3( 0, 1, 0 ); } else { u = p.xy; x = vec3( 1, 0, 0 ); y = vec3( 0, 1, 0 ); } mediump float h = texture2D( sX, u ).a; pore = h; return normalize( n + ( x * ( h - texture2D( sX, u + vec2( 0.006, 0.0 ) ).a ) + y * ( h - texture2D( sX, u + vec2( 0.0, 0.006 ) ).a ) ) * k ); }
  vec3 skyAt( vec3 r ) { return mix( sFa, sFb, smoothstep( - 0.1, 0.9, r.y ) ); }` + SHAFT;
const KIND = {
  // sand and roads: two sets of ripples that wander, grains, sparkles; the shadows of the houses were worked out beforehand
  ground: ['if ( n.y > 0.35 && d < 70.0 ) { mediump float sand = smoothstep( 0.0, 0.07, c.r - c.b * 1.12 ) * smoothstep( 0.12, 0.26, c.g ) * step( c.g, c.r * 1.35 ), fd = exp( - d * 0.05 ); vec2 q = sW.xz; vec4 a = texture2D( sX, q * 0.031 ); float ph = dot( q, vec2( 3.9, 1.7 ) ) + a.b * 15.0, p2 = dot( q, vec2( - 5.2, 7.1 ) ) + a.g * 4.0; vec2 g = vec2( 0.92, 0.39 ) * cos( ph + 0.55 * sin( ph ) ) * 0.34 + vec2( - 0.59, 0.81 ) * cos( p2 ) * 0.1; ' + lo('mediump vec4 b = texture2D( sX, q * 0.9 ); g += ( b.ab - 0.6 ) * 0.22;', 'vec4 b = texture2D( sX, q * 0.43 ); g += ( vec2( texture2D( sX, q * 0.9 + vec2( 0.006, 0. ) ).a, texture2D( sX, q * 0.9 + vec2( 0., 0.006 ) ).a ) - texture2D( sX, q * 0.9 ).a ) * 1.6;') + ' n = normalize( n - vec3( g.x, 0.0, g.y ) * ( 0.12 + 0.88 * sand ) * fd ); c *= 1.0 + ( ( a.b - 0.5 ) * 0.42 + ( b.b - 0.5 ) * 0.22 + ( 0.5 * sin( ph + 0.55 * sin( ph ) ) ) * 0.2 * sand * fd ); mediump float nh = max( dot( n, normalize( sS + V ) ), 0.0 ); spec += ( pow( nh, 30.0 ) * 0.16' + lo('', ' + step( 0.985, texture2D( sX, q * 2.7 ).a ) * pow( nh, 6.0 ) * 0.5 * exp( - d * 0.25 )') + ' ) * sand; }', '', 1],
  // walls and props of the town: a little grain so that big flat colours do not look like plastic
  town: ['if ( d < 34.0 ) { ' + lo('', 'n = bump( n, sW * 0.55, 0.9 * exp( - d * 0.07 ) );') + ' vec2 q = abs( n.y ) > 0.7 ? sW.xz : vec2( sW.x + sW.z, sW.y ); c *= 0.9 + 0.2 * texture2D( sX, q * 0.13 ).b; } spec += pow( max( dot( n, normalize( sS + V ) ), 0.0 ), 22.0 ) * 0.1;', ''],
  boards: [lo('', 'if ( d < 12.0 ) n = bump( n, sW * 0.7, 0.5 * exp( - d * 0.2 ) );') + ' { float g = dot( c, vec3( 0.3, 0.59, 0.11 ) ); c = vec3( 0.7, 0.47, 0.27 ) * ( 0.3 + 5.5 * g ); vec3 h = normalize( vec3( 0.0, 1.0, 0.0 ) + V ); spec += pow( max( dot( n, h ), 0.0 ), 30.0 ) * 0.14; }', ''],
  room: [lo('', 'if ( d < 12.0 ) n = bump( n, sW * 0.7, 0.5 * exp( - d * 0.2 ) );') + ' { vec3 h = normalize( vec3( 0.0, 1.0, 0.0 ) + V ); spec += pow( max( dot( n, h ), 0.0 ), 26.0 ) * 0.16; }', ''],
  // a sponge: soft light through the edges, small pores
  sponge: ['if ( d < 16.0 ) { n = bump( n, sO * 1.7, 3.4 * exp( - d * 0.12 ) ); c *= mix( 1.0, 0.62 + 0.42 * pore, exp( - d * 0.1 ) ); } c *= vec3( 0.86, 0.83, 0.8 );', 'sss = vec3( 1.0, 0.62, 0.16 );'],
  star: ['if ( d < 16.0 ) { n = bump( n, sO * 2.8, 1.9 * exp( - d * 0.14 ) ); c *= mix( 1.0, 0.8 + 0.22 * pore, exp( - d * 0.1 ) ); } c *= 0.9; spec += pow( max( dot( n, normalize( sS + V ) ), 0.0 ), 16.0 ) * 0.12;', 'sss = vec3( 1.0, 0.34, 0.24 );'],
  // a polished shell: a sharp and a wide highlight, and the water above mirrored at the edges
  shell: ['{ vec3 h = normalize( sS + V ); mediump float red = 0.35 + 0.65 * smoothstep( 0.1, 0.4, c.r - c.b ), nh = max( dot( n, h ), 0.0 ), fr = pow( 1.0 - max( dot( n, V ), 0.0 ), 4.0 ); spec += ( pow( nh, 190.0 ) * 2.4 + pow( nh, 26.0 ) * 0.34 ) * red; add += skyAt( reflect( - V, n ) ) * ( 0.05 + 0.62 * fr ) * red; }', 'sss = vec3( 0.55, 0.1, 0.06 );'],
  squid: ['if ( d < 12.0 ) n = bump( n, sO * 3.0, 0.6 * exp( - d * 0.2 ) ); { mediump float nh = max( dot( n, normalize( sS + V ) ), 0.0 ); spec += pow( nh, 60.0 ) * 0.4 + pow( nh, 12.0 ) * 0.1; }', 'sss = vec3( 0.3, 0.62, 0.5 );'],
  folk: ['if ( d < 12.0 ) n = bump( n, sO * 1.5, 0.7 * exp( - d * 0.2 ) ); { mediump float nh = max( dot( n, normalize( sS + V ) ), 0.0 ); spec += pow( nh, 44.0 ) * 0.3; }', 'sss = vec3( 0.75, 0.5, 0.36 );'],
  gloss: ['{ mediump float nh = max( dot( n, normalize( sS + V ) ), 0.0 ), fr = pow( 1.0 - max( dot( n, V ), 0.0 ), 5.0 ); spec += pow( nh, 120.0 ) * 1.1; add += skyAt( reflect( - V, n ) ) * ( 0.03 + 0.4 * fr ); }', ''],
  // thin leaves: the sun shines through from behind
  leaf: ['', 'thru = 0.75;'],
  glow: ['', ''],
}, SKIN = new Set(['sponge', 'star', 'shell', 'squid', 'folk']);
export function toon(o = {}, x = {}) {
  const m = new T.MeshBasicMaterial({ ...o, fog: false }), k = KIND[x.kind] || ['', ''], skin = SKIN.has(x.kind), os = { value: x.os || 1 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { sT: SEA.t, sC: x.dry ? { value: 0 } : SEA.caus, sL: SEA.lit, sD: SEA.dim, sS: SEA.sun, sX: SEA.tex, sM: SEA.shade, sAr: SEA.area, sV: SEA.vol, sVl: SEA.vlo, sVs: SEA.vsz, sDry: SEA.dry, sDens: SEA.dens, sFa: { value: FOG }, sFb: { value: TOP }, sMe: SEA.me, sOs: os });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 sW, sN, sO; varying float sK; uniform float sOs;' + (x.wob ? 'uniform float sT; uniform vec3 sMe; attribute float phase;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nsO = position * sOs; sK = 0.0;\n' + (x.wob || '')).replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
    { vec4 w = vec4( transformed, 1.0 ); vec3 n = normal;
    #ifdef USE_SKINNING
      n = objectNormal;
    #endif
    #ifdef USE_INSTANCING
      w = instanceMatrix * w; n = mat3( instanceMatrix ) * n;
    #endif
      sW = ( modelMatrix * w ).xyz; sN = mat3( modelMatrix ) * n; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <color_fragment>', /* glsl */`#include <color_fragment>${x.key ? '\nif ( max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) < 0.035 ) discard;' : ''}
    { vec3 n = normalize( sN ), E = cameraPosition - sW; if ( ! gl_FrontFacing ) n = - n; float d = length( E ); vec3 V = E / d, add = vec3( 0.0 ), sss = vec3( 0.0 ); mediump float spec = 0.0, thru = 0.0, open = 1.0, sun = 1.0; mediump vec3 c = diffuseColor.rgb;
      ${x.kind === 'leaf' ? 'if ( d < 2.4 && fract( 52.98 * fract( dot( gl_FragCoord.xy, vec2( 0.0671, 0.00584 ) ) ) ) > smoothstep( 0.9, 2.4, d ) ) discard;' : ''}
      ${k[0]} ${k[1]}
      ${x.kind === 'ground' ? '' : /* gouache: a little more colour, laid on in flat soft patches with the odd dry brush mark */ '{ vec2 q = abs( n.y ) > 0.7 ? sW.xz : vec2( sW.x + sW.z, sW.y * 0.6 ); mediump float b = texture2D( sX, q * vec2( 0.05, 0.16 ) ).b' + lo('', ' * 0.6 + texture2D( sX, q * vec2( 0.31, 0.07 ) ).b * 0.4') + '; mediump float g = dot( c, vec3( 0.3, 0.59, 0.11 ) ); c = max( mix( vec3( g ), c, 1.34 ), 0.0 ); c *= ' + (skin ? '0.97 + 0.06' : '0.88 + 0.24') + ' * smoothstep( 0.4, 0.6, b ); }'}
      float nl = dot( n, sS ); mediump vec3 l;
      if ( sDry > 0.5 ) { mediump vec3 v = texture( sV, ( sW + n * 0.24 - sVl ) * sVs ).rgb; l = v * v * 3.0 * ( 0.9 + 0.16 * n.y ) * sDry + 0.1; { mediump float b = smoothstep( - 0.04, 0.06, dot( n, vec3( 0.42, 0.78, 0.46 ) ) - 0.12 ); l *= 0.84 + 0.26 * b; } spec *= dot( l, vec3( 0.3 ) ); add *= 0.5; sss *= 0.35 * l.r; }
      else {
        ${k[2] ? '{ mediump vec2 a = texture2D( sM, ( sW.xz - sAr.xy ) * sAr.zw ).rg; sun = 0.16 + 0.84 * a.r; open = 0.42 + 0.58 * a.g; }' : skin || x.kind === 'leaf' ? '{ mediump vec2 a = texture2D( sM, ( sW.xz - sS.xz * 0.6 - sAr.xy ) * sAr.zw ).rg; sun = 0.25 + 0.75 * a.r; }' : ''}
        float k = nl * 0.5 + 0.5; k = k * k * ( 1.5 - 0.5 * k ) * sun; ${k[2] ? '' : '{ mediump float s = 0.12 + 0.36 * smoothstep( 0.2, 0.25, k ) + 0.46 * smoothstep( 0.5, 0.56, k ); k = mix( k, s, 0.8 ); }'} /* three flat tones instead of one smooth one */ l = mix( sD * open, sL, k ); spec *= sun; add *= 0.4 + 0.6 * sun; }
      mediump float up = smoothstep( 0.1, 0.8, n.y );
      if ( sC > 0.0 && up > 0.0 && d < 60.0 ) { mediump float w = net( sW.xz + sS.xz / sS.y * sW.y * -1.0 ); l += vec3( 0.95, 1.08, 0.92 ) * max( w * 2.5 - 0.42, -0.12 ) * up * sC * ( 0.25 + 0.75 * sun ) * smoothstep( 60.0, 20.0, d ); }
      ${skin ? '{ mediump float e = 1.0 - abs( nl ); add += c * sss * ( smoothstep( 0.35, 1.0, e ) * 0.2 + pow( max( dot( - V, normalize( sS + n * 0.35 ) ), 0.0 ), 3.0 ) * 0.6 + pow( 1.0 - max( dot( n, V ), 0.0 ), 3.0 ) * 0.34 ); }' : ''}
      ${x.kind === 'leaf' ? 'add += c * vec3( 1.3, 1.15, 0.5 ) * thru * sun * ( 0.35 + pow( max( dot( - V, sS ), 0.0 ), 2.0 ) * 1.6 ) * ( 0.35 + 0.65 * sK );' : ''}
      ${x.rim ? 'add += vec3( 0.5, 0.75, 0.9 ) * c * pow( 1.0 - abs( dot( n, V ) ), 2.5 ) * ' + x.rim.toFixed(2) + ';' : ''}
      ${x.kind === 'glow' ? '{ mediump float r = 1.0 - abs( dot( n, V ) ), pu = 0.72 + 0.28 * sin( sK * 6.283 + sT * 2.0 ); l = mix( l, vec3( 1.0 ), 0.55 ); add += ( c * 0.35 + c * c * 1.5 ) * pow( r, 1.6 ) * pu * 1.5 + c * smoothstep( 0.25, 0.0, sO.y ) * smoothstep( - 0.25, 0.0, sO.y ) * 0.9 * pu; }' : ''}
      c = c * l + sL * spec + add;
      if ( sC > 0.9 ) { vec3 rd = - V; c *= exp( - d * vec3( 0.0135, 0.0032, 0.0022 ) ); float f = d * sDens; f = 1.0 - exp( - f * sqrt( f ) ); c = mix( c, skyAt( vec3( rd.x, max( rd.y, 0.0 ) * 0.8 - 0.08, rd.z ) ), f ); c += vec3( 0.36, 0.8, 0.76 ) * seaShaft( cameraPosition, rd, d ) * 0.3; }
      diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => 'sea' + (x.kind || '') + (x.key ? 'k' : '') + (x.wob ? 'w' + x.wob.length : '') + (x.rim ? 'r' + x.rim : '') + (x.dry ? 'd' : '');
  return m;
}
// everything that came from a file gets the sea light; its own picture and colours stay
// a few plants and fences in the town file have a black picture background that is meant to be see-through, and a few panes have no picture at all
const CUT = /_b_(20|51|71|83|93|94)$/, PLAIN = [0xb9cdd8, 0x9fe0ea], BY = { sea_bob: 'sponge', sea_star: 'star', sea_boss: 'shell', sea_squid: 'squid', sea_folk: 'folk', sea_boat: 'gloss', sea_diner: 'room', sea_house: 'room', sea_town: 'town', sea_chum: 'room', sea_plankton: 'folk', sea_karen: 'gloss', sea_gary: 'folk', sea_pearl: 'folk', sea_sandy: 'folk', sea_fish30: 'folk', sea_fish70: 'folk', sea_fish90: 'folk' };
export function repaint(root, file) { const map = new Map(); root.traverse(o => { if (!o.isMesh) return; const m = o.material; let kind = BY[file], q = o; while (q.parent && q.parent !== root) q = q.parent; if (kind === 'town' && /ground|plat/.test(q.name)) kind = 'ground'; if (file === 'sea_diner' && m.name === 'mat7') kind = 'boards'; const id = m.uuid + kind; let n = map.get(id); if (!n) { const bare = !m.map && m.name === 'Merged_materials', cut = CUT.test(m.name); map.set(id, n = toon({ map: m.map, color: bare ? new T.Color(PLAIN[m.vertexColors ? 0 : 1]) : m.color, vertexColors: m.vertexColors, side: cut ? T.DoubleSide : m.side, transparent: m.transparent, forceSinglePass: true, opacity: m.opacity, depthWrite: !m.transparent }, { key: cut, kind, os: file === 'sea_star' ? .0079 : 1 })); n.name = m.name; m.dispose(); } if (n.map) n.map.anisotropy = QUAL.low ? 2 : 6; o.material = n; o.castShadow = o.receiveShadow = false; }); return root; }
