import { pause } from './net.js';
// Material extensions: cascaded shadows on everything, plus parallax occlusion
// mapping, metallic-flake clearcoat paint and translucent leaves.
import * as T3 from 'three';
import { CSMShader } from 'three/addons/csm/CSMShader.js';
import { GAR } from './garplan.js';

// extra per-program features can be switched off for weak chips
// chosen in the settings sheet
const wanted = (() => { try { return new URLSearchParams(location.search).get('q') || localStorage.getItem('quality') || 'auto'; } catch { return 'auto'; } })();
export const CHIP = (() => { try { const g = document.createElement('canvas').getContext('webgl', { powerPreference: 'high-performance' }), e = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return n; } catch { return ''; } })();
const small = /Intel(?!.*\bArc)|Radeon(\(TM\)|\(R\))? (Graphics|Vega|R\d)|Vega \d|SwiftShader|Basic Render|llvmpipe|Mali|Adreno|PowerVR/i.test(CHIP) && !/NVIDIA|GeForce|Radeon RX|Radeon Pro/i.test(CHIP);
// low: fewer people, blades and drops (phones, to save memory). lite: the simplified picture, only when somebody picks Light in the settings
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
export const QUAL = { small, phone, full: wanted === 'high', lite: wanted === 'low', low: wanted === 'low' || wanted === 'auto' && phone };
export const CASCADES = QUAL.lite ? 2 : 3;
export const U = {
  CSM_cascades: { value: Array.from({ length: CASCADES }, () => new T3.Vector2()) },
  cameraNear: { value: 0.1 },
  shadowFar: { value: 150 },
  uSunV: { value: new T3.Vector3(0, 1, 0) },
  uPom: { value: 1 },
  uFlake: { value: 1 },
  uLeaf: { value: 1 },
  // baked house lighting: L1 spherical-harmonic probe volume + floor lightmap + room reflection probe
  uRoom: { value: null }, uRoomC: { value: new T3.Vector3() }, uRoomA: { value: new T3.Vector3(-10, 0, -7) }, uRoomB: { value: new T3.Vector3(10, 3, 14) }, uRoomOn: { value: 0 },
  uPlanar: { value: null }, uPlanarM: { value: new T3.Matrix4() }, uPlanarOn: { value: 0 },
  uFloorY: { value: 0 }, uUpD: { value: new T3.Vector3() }, uUpL: { value: new T3.Vector3() }, // the mansion: height of the floor in use, daylight and lamplight in its rooms
  uCut: { value: new T3.Vector4(0, 0, 0, 0) }, // player position, w = how open the cut-away is
  uWet: { value: null }, uCau: { value: null }, uCauOn: { value: 0 }, uSunW: { value: new T3.Vector3(0, 1, 0) }, uSunC: { value: new T3.Color() }, uTime: { value: 0 },
  uSeaA: { value: new T3.Vector3() }, uSeaAC: { value: new T3.Color(0) }, uSeaB: { value: new T3.Vector3() }, uSeaN: { value: 1 }, uSeaBC: { value: new T3.Color(0) }, // bright things mirrored in the sea: a firework and the wheel
  uGarL: { value: new T3.Vector3( 3, 3, 3 ) }, uGarD: { value: new T3.Vector3() }, uGarOn: { value: 0 }, // the garage: its lamps and the daylight at the door
  uSH: { value: Array.from({ length: 4 }, () => new T3.Vector3()) }, uSky: { value: null }, uSkyI: { value: 1 }, // light version: the sky as four numbers per colour and one small picture
  uRain: { value: 0 }, uCar: { value: new T3.Matrix4() }, // how wet it is outside; world -> car space for the drops on its glass
};
// the terrace pool of the mansion: base = the deck around it, y = the water line
export const POOL = { x0: 27, x1: 41, z0: -4, z1: 4, base: 3.7, y: 3.58, deep: 1.7, cx: 34, cz: 0 }, WET = { x: 23, z: -8, w: 22, d: 16 };
const f1 = v => { const s = String(v); return /[.e]/.test(s) ? s : s + '.'; };
const WORLD = /* glsl */`
uniform float uRoomOn, uPlanarOn, uCauOn, uTime; uniform sampler2D uPlanar, uWet, uCau; uniform samplerCube uRoom; uniform vec3 uRoomC, uRoomA, uRoomB, uSunW, uSunC; uniform mat4 uPlanarM, uCar; uniform float uRain, uFloorY; uniform vec4 uCut; uniform vec3 uUpD, uUpL, uGarL, uGarD; uniform float uGarOn;
vec3 gWP; float gWet = 0.0, gUnder = 0.0, gPud = 0.0;
float wHash( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float wNoise( vec2 p ){ vec2 i = floor( p ), u = fract( p ); u = u * u * ( 3.0 - 2.0 * u ); return mix( mix( wHash( i ), wHash( i + vec2( 1, 0 ) ), u.x ), mix( wHash( i + vec2( 0, 1 ) ), wHash( i + 1.0 ), u.x ), u.y ); }
bool inUp( vec3 p ){ return abs( p.x ) < 22.22 && p.z > - 13.1 && p.z < 5.22 && p.y > 3.2 && p.y < 11.2; }
  bool inGar( vec3 p ){ return p.x > ${f1(GAR.x0 - .05)} && p.x < ${f1(GAR.x1 + .05)} && p.z > ${f1(GAR.z0 - .05)} && p.z < ${f1(GAR.z1 + .02)} && p.y < ${f1(GAR.h + .5)}; }
  bool indoors( vec3 p ){ return inUp( p ) || inGar( p ); }
  // what a shiny thing in the garage mirrors: three hanging light tubes, dark ceiling, concrete, and the open door
  vec3 garR( vec3 p, vec3 R, float r, vec3 sky ){ vec3 A = vec3( ${f1(GAR.x0)}, 0.0, ${f1(GAR.z0)} ), B = vec3( ${f1(GAR.x1)}, ${f1(GAR.h)}, ${f1(GAR.z1)} ), m = max( ( A - p ) / R, ( B - p ) / R ); float t = min( min( m.x, m.y ), m.z ); vec3 q = p + R * max( t, 0.0 );
    float up = smoothstep( ${f1(GAR.h - .4)}, ${f1(GAR.h - .1)}, q.y ), dn = smoothstep( 0.4, 0.05, q.y ); vec3 c = uGarL * mix( mix( 0.12, 0.17, dn ), 0.05, up );
    if ( uGarOn > 0.0 ) { vec3 d = q - vec3( ${f1(GAR.cx)}, 1.5, 1.0 ); c = mix( c, textureLod( uRoom, vec3( - d.x, d.yz ), sqrt( r ) * 6.0 ).rgb * uGarL, uGarOn ); } // the real walls, from a picture taken once
    float dr = smoothstep( 0.4 + r * 3.0, - 0.1 - r * 3.0, abs( q.x - ${f1(GAR.cx)} ) - ${f1(GAR.door)} ) * smoothstep( ${f1(GAR.dh + .2)}, ${f1(GAR.dh - .3)}, q.y ) * smoothstep( ${f1(GAR.z1 - .4)}, ${f1(GAR.z1 - .05)}, q.z ); c = mix( c, mix( vec3( dot( sky, vec3( 0.33 ) ) ), sky, 0.4 ) * 0.6, dr );
    if ( R.y > 0.01 ) { float h = ( 3.45 - p.y ) / R.y; if ( h > 0.0 ) { vec3 s = p + R * h; float w = 0.13, b = 0.03 + h * r * 0.9, x = min( abs( s.x - ${f1(GAR.cx)} ), abs( abs( s.x - ${f1(GAR.cx)} ) - 8.7 ) ); c += uGarL * 7.0 * ( w / ( w + b * 0.8 ) ) * smoothstep( w + b, max( w - b, 0.0 ), x ) * smoothstep( 15.6, 14.6, abs( s.z - 1.0 ) ); } }
    return c; }
  vec3 upE( vec3 p, vec3 n ){ // daylight fades away from the tall windows, lamps and coves fill the rest
    float w = exp( - max( 5.0 - p.z, 0.0 ) / 6.0 ) * ( 0.62 + 0.38 * n.z ) + 0.55 * exp( - max( 22.0 - abs( p.x ), 0.0 ) / 4.5 ) * ( 0.65 + 0.35 * n.x * sign( p.x ) ); float hall = abs( p.x ) < 6.0 ? 1.25 : 1.0;
    return uUpD * hall * ( 0.3 + 0.06 * n.y + w ) + uUpL * ( 0.78 + 0.16 * n.y + 0.06 * abs( n.x ) ); }
  bool inPool( vec3 p ){ return p.x > ${f1(POOL.x0 - .02)} && p.x < ${f1(POOL.x1 + .02)} && p.z > ${f1(POOL.z0 - .02)} && p.z < ${f1(POOL.z1 + .02)}; }`;
const START = ext => /* glsl */`#include <clipping_planes_fragment>
  gWP = cameraPosition - ( vViewPosition * mat3( viewMatrix ) );
  ${ext.hole ? 'if ( inPool( gWP ) ) discard;' : ''}
  ${ext.wall ? /* glsl */`if ( uCut.w > 0.0 && gWP.y - uCut.y > 0.55 && gWP.y - uCut.y < 3.62 ) { // dither away walls between the camera and the player
    vec2 a = cameraPosition.xz, d = uCut.xz - a; float t = clamp( dot( gWP.xz - a, d ) / dot( d, d ), 0.0, 1.0 ), r = length( gWP.xz - a - d * t );
    float along = dot( normalize( d ), uCut.xz - gWP.xz ), k = uCut.w * smoothstep( 1.75, 1.15, r ) * smoothstep( 0.1, 0.5, along ) * smoothstep( 0.55, 1.0, gWP.y - uCut.y );
    k = smoothstep( 0.12, 0.88, k ); if ( k * 1.02 > fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) + 0.01 ) discard; }` : ''}`;
// micro surface imperfections: smudges, fine scratches and dust break up every indoor highlight; the pool deck gets wet
const MICRO = /* glsl */`#include <roughnessmap_fragment>
  if ( indoors( gWP ) ) {
    vec2 q = abs( vNormal.y ) > 2.0 ? gWP.xy : gWP.xz + gWP.y * vec2( 0.73, 0.41 );
    float fade = smoothstep( 14.0, 4.0, vViewPosition.z ), sm = wNoise( q * 2.3 ) * 0.6 + wNoise( q * 9.0 + 4.0 ) * 0.4, sc = smoothstep( 0.93, 1.0, wNoise( vec2( q.x * 160.0 + q.y * 40.0, q.y * 7.0 ) ) );
    roughnessFactor = clamp( roughnessFactor + ( ( sm - 0.45 ) * 0.22 + sc * 0.12 ) * fade * ( 1.0 - abs( roughnessFactor - 0.4 ) ), 0.03, 1.0 );
  }
  if ( uCauOn > 0.0 && abs( gWP.x - ${f1(WET.x + WET.w / 2)} ) < ${f1(WET.w / 2)} && abs( gWP.z - ${f1(WET.z + WET.d / 2)} ) < ${f1(WET.d / 2)} && gWP.y > ${f1(POOL.base - 2.2)} && gWP.y < ${f1(POOL.base + .25)} ) { vec2 q = gWP.xz; gUnder = inPool( gWP ) ? step( gWP.y, ${f1(POOL.y)} ) : 0.0; gWet = max( gUnder, textureLod( uWet, ( gWP.xz - vec2( ${f1(WET.x)}, ${f1(WET.z)} ) ) / vec2( ${f1(WET.w)}, ${f1(WET.d)} ), 0.0 ).r );
      float pud = smoothstep( 0.25, 0.75, gWet + ( wNoise( q * 3.1 ) - 0.5 ) * 0.5 ) * step( 0.02, gWet ); gWet = pud; roughnessFactor = mix( roughnessFactor, 0.12, pud ); diffuseColor.rgb *= mix( 1.0, 0.66, pud ); }`;
// rain outside: everything darkens, flat ground collects puddles, drops draw rings in them
const WETG = /* glsl */`#include <metalnessmap_fragment>
  if ( uRain > 0.02 && ! indoors( gWP ) ) { vec3 gu = normalize( vNormal ) * mat3( viewMatrix ); float up = smoothstep( 0.4, 0.95, gu.y ); gPud = uRain * up * smoothstep( 0.44, 0.62, wNoise( gWP.xz * 0.35 ) * 0.7 + wNoise( gWP.xz * 1.7 ) * 0.3 ) * step( gWP.y, 0.4 );
    float lawn = smoothstep( - 0.008, 0.012, diffuseColor.g - max( diffuseColor.r, diffuseColor.b ) ); gPud *= 1.0 - lawn; up *= 1.0 - 0.85 * lawn; // grass soaks the water up instead of mirroring the sky
    roughnessFactor = mix( roughnessFactor * ( 1.0 - 0.45 * uRain * up ), 0.05, gPud ); diffuseColor.rgb *= 1.0 - 0.34 * uRain * ( 0.4 + 0.6 * up ) - 0.2 * gPud; }`;
const RINGS = /* glsl */`#include <emissivemap_fragment>
  if ( gPud > 0.05 ) { vec3 rn = vec3( 0.0 ); for ( int i = 0; i < 2; i ++ ) { vec2 g = gWP.xz * ( i == 0 ? 2.6 : 4.1 ) + float( i ) * 3.7, id = floor( g ); float t = fract( uTime * 0.9 + wHash( id ) ); vec2 q = fract( g ) - 0.5 - ( vec2( wHash( id + 1.3 ), wHash( id + 8.1 ) ) - 0.5 ) * 0.4; float d = length( q ), w = sin( ( d - t * 0.45 ) * 60.0 ) * smoothstep( 0.07, 0.0, abs( d - t * 0.45 ) ) * ( 1.0 - t ); rn.xz += q / max( d, 0.01 ) * w; }
    normal = normalize( mix( normal, normalize( vNormal ), gPud ) + mat3( viewMatrix ) * rn * 0.35 * gPud * smoothstep( 24.0, 8.0, vViewPosition.z ) ); }`;
const GI = planar => /* glsl */`
  if ( inUp( gWP ) ) {
    vec3 wn = normalize( normal * mat3( viewMatrix ) ), gn = normalize( vNormal * mat3( viewMatrix ) ); if ( ! gl_FrontFacing ) gn = - gn;
    vec3 E = upE( gWP, wn ); irradiance = E; iblIrradiance = vec3( 0.0 );
    #ifdef USE_ENVMAP
    if ( uRoomOn > 0.5 ) { vec3 R = normalize( reflect( - geometryViewDir, normal ) * mat3( viewMatrix ) );
      // parallax-correct the room probe against the room box
      vec3 a = ( uRoomB - gWP ) / R, b = ( uRoomA - gWP ) / R, m = max( a, b ); float t = min( min( m.x, m.y ), m.z ); bool in_ = all( greaterThan( gWP, uRoomA - 0.3 ) ) && all( lessThan( gWP, uRoomB + 0.3 ) );
      vec3 q = in_ ? gWP + R * max( t, 0.0 ) - uRoomC : R; float lum = dot( E, vec3( 0.33 ) ); vec3 pr = textureLod( uRoom, vec3( - q.x, q.yz ), sqrt( material.roughness ) * 5.0 ).rgb;
      radiance = min( in_ ? pr : E * 0.318, vec3( 12.0 ) );
      ${planar ? /* glsl */`if ( uPlanarOn > 0.5 && gn.y > 0.9 && abs( gWP.y - uFloorY ) < 0.07 && material.roughness < 0.6 ) { vec4 c = uPlanarM * vec4( gWP, 1.0 ); vec2 uv = c.xy / c.w + ( wn.xz - gn.xz ) * 0.12; float rr = material.roughness;
        vec3 pl = textureLod( uPlanar, uv, clamp( rr * 7.0, 0.0, 5.0 ) ).rgb; radiance = mix( min( pl, vec3( 12.0 ) ), radiance, smoothstep( 0.42, 0.6, rr ) ); }` : ''}
    }
    #ifdef USE_CLEARCOAT
    clearcoatRadiance = min( clearcoatRadiance, radiance + 0.2 );
    #endif
    #endif
  }
  if ( inGar( gWP ) ) {
    vec3 wn = normalize( normal * mat3( viewMatrix ) ); float dz = max( ${f1(GAR.z1)} - gWP.z, 0.0 ), dx = max( abs( gWP.x - ${f1(GAR.cx)} ) - ${f1(GAR.door)}, 0.0 );
    irradiance = uGarL * ( 0.62 + 0.38 * wn.y + 0.1 * abs( wn.x ) ) * ( 0.82 + 0.18 * smoothstep( 0.0, 1.2, gWP.y ) ) + uGarD * exp( - dz / 5.5 - dx / 3.0 ) * ( 0.55 + 0.45 * wn.z ); iblIrradiance = vec3( 0.0 );
    #ifdef USE_ENVMAP
    mat3 vm = mat3( viewMatrix ); radiance = min( garR( gWP, normalize( reflect( - geometryViewDir, normal ) * vm ), material.roughness, radiance ), vec3( 14.0 ) );
    #ifdef USE_CLEARCOAT
    clearcoatRadiance = min( garR( gWP, normalize( reflect( - geometryViewDir, geometryClearcoatNormal ) * vm ), 0.02, clearcoatRadiance ), vec3( 14.0 ) );
    #endif
    #endif
  }
  #include <lights_fragment_end>
  if ( uCauOn > 0.0 && gWP.x > ${f1(POOL.x0 - 6)} && gWP.x < ${f1(POOL.x1 + 5)} && abs( gWP.z ) < 9.0 && gWP.y > ${f1(POOL.base - 2.2)} ) {
    if ( gUnder > 0.5 || ( gWP.y < ${f1(POOL.y)} && inPool( gWP ) ) ) { // sunlight focused by the moving surface
      float dep = ${f1(POOL.y)} - gWP.y; vec2 s = gWP.xz + uSunW.xz / max( uSunW.y, 0.3 ) * dep * 0.62; vec2 u = ( s - vec2( ${f1(POOL.x0)}, ${f1(POOL.z0)} ) ) / vec2( ${f1(POOL.x1 - POOL.x0)}, ${f1(POOL.z1 - POOL.z0)} );
      vec3 c = vec3( textureLod( uCau, u + 0.0012, 0.0 ).r, textureLod( uCau, u, 0.0 ).r, textureLod( uCau, u - 0.0012, 0.0 ).r );
      reflectedLight.directDiffuse += max( c - 0.55, vec3( - 0.3 ) ) * uSunC * uCauOn * 0.24 * exp( - dep * 0.35 ) * diffuseColor.rgb * ( 0.45 + 0.55 * abs( ( normal * mat3( viewMatrix ) ).y ) );
    } else if ( gWP.y > ${f1(POOL.base + .1)} ) { vec2 u = vec2( gWP.x * 0.036 + gWP.z * 0.06, gWP.y * 0.16 + gWP.z * 0.05 + gWP.x * 0.013 ); reflectedLight.directDiffuse += max( textureLod( uCau, u, 0.0 ).r - 0.95, 0.0 ) * uSunC * uCauOn * 0.022 * smoothstep( 8.0, 1.0, abs( gWP.z - ${f1(POOL.cz)} ) ) * diffuseColor.rgb; }
  }`;

const EPOXY = /* glsl */`
  if ( gWP.y < 0.12 ) { // clear epoxy over the concrete: hardly visible from above, a soft mirror towards the horizon
    vec3 gn = normalize( vNormal * mat3( viewMatrix ) ); if ( abs( gn.y ) > 0.9 ) { mat3 vm = mat3( viewMatrix ); vec3 V = geometryViewDir * vm, n = normalize( vec3( 0.0, 1.0, 0.0 ) + ( normal * vm - gn ) * 0.12 ); float f = 0.04 + 0.96 * pow( 1.0 - saturate( dot( V, n ) ), 5.0 ); reflectedLight.indirectSpecular += min( garR( gWP, reflect( - V, n ), 0.1, vec3( 0.3 ) * uGarD ), vec3( 8.0 ) ) * f * 0.8; reflectedLight.indirectDiffuse *= 0.93; } }`;
const ARGS = 'const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight';

const lightWrap = ( leaf, human ) => /* glsl */`
#include <lights_physical_pars_fragment>
uniform vec3 uSunV; uniform float uLeaf;
float gSelfShadow = 1.0;
void RE_Direct_Ext( ${ARGS} ) {
  IncidentLight dl = directLight;
  if ( dot( dl.direction, uSunV ) > 0.999 ) dl.color *= gSelfShadow;
  RE_Direct_Physical( dl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  ${leaf ? /* glsl */`
  // light arriving on the far side of the leaf is filtered by the leaf and scattered to the viewer
  float back = saturate( dot( - geometryNormal, dl.direction ) );
  float through = pow( saturate( dot( geometryViewDir, - normalize( dl.direction + geometryNormal * 0.25 ) ) ), 5.0 );
  vec3 tint = material.diffuseColor * vec3( 1.25, 1.55, 0.45 );
  reflectedLight.directDiffuse += uLeaf * dl.color * tint * ( back * 0.65 + through * 1.4 ) * RECIPROCAL_PI;` : ''}
  ${human ? HUMAN_LIGHT : ''}
}
#undef RE_Direct
#define RE_Direct RE_Direct_Ext
`;

// rain on the windscreen: beads that sit, swell and run
const dropsPatch = f => f.replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
  if ( uRain > 0.02 && ! inGar( gWP ) ) { vec3 cp = ( uCar * vec4( gWP, 1.0 ) ).xyz; vec2 b = vec2( cp.x, cp.z * 0.85 - cp.y * 0.55 ); float bead = 0.0; vec2 sl = vec2( 0.0 );
    for ( int i = 0; i < 3; i ++ ) { float s = i == 0 ? 16.0 : i == 1 ? 34.0 : 62.0, run = i == 0 ? uTime * 0.35 : 0.0; vec2 g = b * s + float( i ) * 7.3; float col = wHash( vec2( floor( g.x ), 3.0 ) ); g.y = g.y * ( i == 0 ? 0.45 : 1.0 ) - run * ( 0.4 + col ); vec2 id = floor( g ), q = fract( g ) - 0.5 - ( vec2( wHash( id ), wHash( id + 9.1 ) ) - 0.5 ) * 0.5;
      float life = fract( wHash( id + 4.7 ) + uTime * 0.11 ), r = ( 0.12 + 0.2 * wHash( id + 2.2 ) ) * smoothstep( 0.0, 0.2, life ) * smoothstep( 1.0, 0.8, life ) * step( wHash( id + 6.6 ), 0.35 + 0.45 * uRain ), d = length( q ); float m = smoothstep( r, r * 0.6, d ) * step( 0.02, r ); bead = max( bead, m ); sl += q / max( r, 0.05 ) * m; }
    normal = normalize( normal + mat3( viewMatrix ) * vec3( sl.x, 0.0, sl.y ) * 0.55 ); diffuseColor.a = mix( diffuseColor.a, 0.5, bead * 0.6 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.23, 0.26 ), bead * ( 0.35 + 0.65 * smoothstep( 0.1, 0.9, length( sl ) ) ) ); }`);

// the sea: rolling swell and ripples in the normal, colour from depth, a foam line that runs up the beach and streaks of coloured light at night
const seaPatch = f => f.replace('bool inUp(', `
uniform float uSeaN; uniform vec3 uSeaA, uSeaAC, uSeaB, uSeaBC; float gFoam = 0.0; vec3 gSea = vec3( 0.0 );
vec2 seaG( vec2 p, float t ) { vec2 g = vec2( 0.0 ); g += vec2( 0.9, 0.35 ) * cos( dot( p, vec2( 0.9, 0.35 ) ) * 0.55 + t * 0.9 ) * 0.045; g += vec2( 0.6, -0.8 ) * cos( dot( p, vec2( 0.6, -0.8 ) ) * 1.1 + t * 1.3 ) * 0.04; float e = 0.06; vec2 a = p * 1.7 + vec2( t * 0.55, t * 0.2 ), b = p * 4.3 - vec2( t * 0.5, t * 0.7 ); float n0 = wNoise( a ), m0 = wNoise( b ); g += vec2( wNoise( a + vec2( e, 0.0 ) ) - n0, wNoise( a + vec2( 0.0, e ) ) - n0 ) * 1.7; g += vec2( wNoise( b + vec2( e, 0.0 ) ) - m0, wNoise( b + vec2( 0.0, e ) ) - m0 ) * 1.0; return g; }
bool inUp(`)
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 p = gWP.xz; float dist = vViewPosition.z, k = 1.0 / ( 1.0 + max( dist, 0.0 ) * 0.035 ); vec2 g = seaG( p, uTime ) * mix( 0.45, 1.9, k ); normal = normalize( mat3( viewMatrix ) * normalize( vec3( -g.x, 1.0, -g.y ) ) );
  float edge = p.x - 229.6 - 1.5 * sin( uTime * 0.42 + p.y * 0.05 ) - 0.9 * wNoise( vec2( p.y * 0.35, uTime * 0.25 ) ), deep = smoothstep( 0.0, 30.0, p.x - 231.0 );
  float lace = wNoise( p * vec2( 1.6, 1.1 ) + vec2( uTime * 0.25, 0.0 ) ) * 0.6 + wNoise( p * 4.2 ) * 0.4, beach = step( 10.0, p.y ) * step( p.y, 178.0 ); gFoam = beach * max( smoothstep( 1.5, 0.0, abs( edge - 0.7 ) ) * smoothstep( 0.32, 0.6, lace ), smoothstep( 0.8, 0.0, abs( edge - 6.5 - 2.0 * sin( p.y * 0.07 + uTime * 0.2 ) ) ) * smoothstep( 0.5, 0.75, lace ) * 0.7 );
  diffuseColor.rgb = mix( vec3( 0.16, 0.42, 0.40 ), vec3( 0.012, 0.075, 0.115 ), deep ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.92, 0.94 ), clamp( gFoam, 0.0, 1.0 ) ); roughnessFactor = mix( roughnessFactor, 0.7, clamp( gFoam, 0.0, 1.0 ) ) + 0.06 * ( 1.0 - k );
  vec3 V = normalize( gWP - cameraPosition ), n2 = normalize( vec3( -g.x * 1.2, 1.0, -g.y * 1.2 ) ), r = reflect( V, n2 ); r.y = abs( r.y ); vec3 da = normalize( uSeaA - gWP ), db = normalize( uSeaB - gWP ); float ha = dot( normalize( r.xz ), normalize( da.xz ) ), hb = dot( normalize( r.xz ), normalize( db.xz ) );
  gSea = uSeaAC * pow( max( ha, 0.0 ), 60.0 ) * exp( - pow( ( r.y - da.y ) * 3.0, 2.0 ) ) * 0.35 + uSeaBC * pow( max( hb, 0.0 ), 90.0 ) * exp( - pow( ( r.y - db.y ) * 3.0, 2.0 ) ) * 0.5; }`)
  .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += gSea * ( 1.0 - gFoam );').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectSpecular *= uSeaN;');
// wet sand where the waves have just been
const sandPatch = f => f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{ float e = gWP.x - 228.2 - 1.2 * sin( uTime * 0.42 - 0.7 + gWP.z * 0.05 ) - 0.8 * wNoise( vec2( gWP.z * 0.35, 3.0 ) ), w = smoothstep( -1.6, 0.4, e ) * step( 6.0, gWP.z ) * step( gWP.z, 182.0 ); diffuseColor.rgb *= mix( 0.92 + 0.12 * wNoise( gWP.xz * 0.6 ), 0.55, w ); roughnessFactor = mix( roughnessFactor, 0.28, w ); }`);

const registered = new WeakSet();
// The same light with less work: a lamp that is off or out of reach adds nothing, and the side of a wall that faces away from the sun needs no shadow lookup.
const LIGHTS = plain => { let f = CSMShader.lights_fragment_begin; const a = 'RE_Direct( directLight,'; f = f.replace(a, 'if ( directLight.visible ) ' + a); return plain ? f.replace('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]', 'directLight.color *= ( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow( directionalShadowMap[ i ]') : f; };
/* ---- the light version for weak chips: the same sun, sky, lamps, rooms and puddles, worked out with a fraction of the texture reads ---- */
const LITE_PARS = /* glsl */`#include <shadowmap_pars_fragment>
uniform vec3 uSH[4]; uniform sampler2D uSky; uniform float uSkyI;
vec3 skyE( vec3 n ){ return max( uSH[0] + uSH[1] * n.x + uSH[2] * n.y + uSH[3] * n.z, vec3( 0.0 ) ) * uSkyI; }
vec3 skyR( vec3 d, float r ){ return textureLod( uSky, vec2( atan( d.z, d.x ) * 0.15915494 + 0.5, asin( clamp( d.y, -1.0, 1.0 ) ) * 0.31830989 + 0.5 ), r * 5.0 ).rgb * uSkyI; }
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
float liteSh( sampler2D m, vec2 sz, float bias, vec4 c ){ vec3 q = c.xyz / c.w; q.z += bias; if ( q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || q.z > 1.0 ) return 1.0;
  vec2 p = q.xy * sz - 0.5, f = fract( p ), a = ( floor( p ) + 0.5 ) / sz, e = 1.0 / sz;
  vec4 s = step( vec4( q.z ), vec4( unpackRGBAToDepth( textureLod( m, a, 0.0 ) ), unpackRGBAToDepth( textureLod( m, a + vec2( e.x, 0.0 ), 0.0 ) ), unpackRGBAToDepth( textureLod( m, a + vec2( 0.0, e.y ), 0.0 ) ), unpackRGBAToDepth( textureLod( m, a + e, 0.0 ) ) ) );
  return mix( mix( s.x, s.y, f.x ), mix( s.z, s.w, f.x ), f.y ); }
#endif`;
const LITE = soft => /* glsl */`
vec3 geometryPosition = - vViewPosition, geometryNormal = normal, geometryViewDir = normalize( vViewPosition ), geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
geometryClearcoatNormal = clearcoatNormal;
#endif
IncidentLight directLight; directLight.visible = true;
#if NUM_DIR_LIGHTS > 0
directLight.direction = directionalLights[0].direction; directLight.color = directionalLights[0].color;
if ( ${soft ? 'true' : 'dot( normal, directLight.direction ) > 0.0'} ) {
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
  if ( receiveShadow ) { float ld = vViewPosition.z / ( shadowFar - cameraNear ), k = 1.0;
    if ( ld < CSM_cascades[0].y ) k = liteSh( directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowBias, vDirectionalShadowCoord[0] );
    else if ( ld < CSM_cascades[1].y ) k = mix( liteSh( directionalShadowMap[1], directionalLightShadows[1].shadowMapSize, directionalLightShadows[1].shadowBias, vDirectionalShadowCoord[1] ), 1.0, smoothstep( 0.8, 1.0, ld / CSM_cascades[1].y ) );
    directLight.color *= mix( 1.0, k, directionalLightShadows[0].shadowIntensity ); }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#endif
#if NUM_POINT_LIGHTS > 0
for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { vec3 pl = pointLights[i].position - geometryPosition; float d2 = dot( pl, pl ), pd = pointLights[i].distance; if ( d2 > pd * pd || pointLights[i].color.r + pointLights[i].color.g + pointLights[i].color.b <= 0.0 ) continue;
  float d = sqrt( d2 ); pl /= d; vec3 pc = pointLights[i].color * getDistanceAttenuation( d, pd, pointLights[i].decay ); float nl = saturate( dot( normal, pl ) ), sh = 2.0 / max( material.roughness * material.roughness * material.roughness * material.roughness, 0.002 ), nh = saturate( dot( normal, normalize( pl + geometryViewDir ) ) );
  reflectedLight.directDiffuse += pc * nl * RECIPROCAL_PI * material.diffuseColor; reflectedLight.directSpecular += pc * nl * material.specularColor * min( ( sh + 2.0 ) * 0.04 * pow( nh, sh ), 40.0 ); }
#endif
vec3 wNrm = normal * mat3( viewMatrix ), iblIrradiance = vec3( 0.0 ), clearcoatRadiance = vec3( 0.0 ), irradiance = ambientLightColor + skyE( wNrm );
#if NUM_HEMI_LIGHTS > 0
irradiance += getHemisphereLightIrradiance( hemisphereLights[0], normal );
#endif
vec3 radiance = skyR( normalize( reflect( - geometryViewDir, normal ) * mat3( viewMatrix ) ), material.roughness );
#ifdef USE_CLEARCOAT
clearcoatRadiance = skyR( normalize( reflect( - geometryViewDir, clearcoatNormal ) * mat3( viewMatrix ) ), material.clearcoatRoughness );
#endif`;
const LITE_END = /* glsl */`
  reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * material.diffuseColor;
  { vec2 ab = DFGApprox( normal, geometryViewDir, material.roughness ); reflectedLight.indirectSpecular += radiance * ( material.specularColor * ab.x + material.specularF90 * ab.y ); }
  #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
  #endif`;
// walls, ground, furniture and leaves on weak chips: one matte term, one highlight, and a mirrored sky only where something is smooth enough to show it
const PLAIN_MAT = /* glsl */`
PhysicalMaterial material; material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor ); material.roughness = clamp( roughnessFactor, 0.0525, 1.0 ); material.specularColor = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor ); material.specularF90 = 1.0;`;
// what each corner of a triangle hands to the pixels is the other big cost on these chips: the place in the shadow maps, the fog distance and the same picture position three times over can all be worked out from two values
const slim = (f, m) => { const same = ['normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'aoMap', 'emissiveMap', 'alphaMap'].filter(k => m[k] && m.map && m[k].channel === m.map.channel && ['x', 'y'].every(a => m[k].repeat[a] === m.map.repeat[a] && m[k].offset[a] === m.map.offset[a]) && m[k].rotation === m.map.rotation), V = { normalMap: 'vNormalMapUv', roughnessMap: 'vRoughnessMapUv', metalnessMap: 'vMetalnessMapUv', bumpMap: 'vBumpMapUv', aoMap: 'vAoMapUv', emissiveMap: 'vEmissiveMapUv', alphaMap: 'vAlphaMapUv' };
  let uv = T3.ShaderChunk.uv_pars_fragment; for (const k of same) uv = uv.replace(new RegExp('varying vec2 ' + V[k] + ';'), '#define ' + V[k] + ' vMapUv');
  return f.replace('#include <uv_pars_fragment>', uv).replace('#include <fog_pars_fragment>', T3.ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth;', '#define vFogDepth vViewPosition.z')).replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\nuniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];\n#endif')
    .replace(/vDirectionalShadowCoord\[([01])\]/g, 'directionalShadowMatrix[$1] * vec4( gWP + normalize( vNormal ) * mat3( viewMatrix ) * directionalLightShadows[$1].shadowNormalBias, 1.0 )'); };
const PLAIN = leaf => LITE(leaf).replace(/RE_Direct\( directLight[^;]*;/, /* glsl */`{ float nl = saturate( dot( normal, directLight.direction ) ), r2 = max( material.roughness * material.roughness, 0.02 ), sh = 2.0 / ( r2 * r2 ), nh = saturate( dot( normal, normalize( directLight.direction + geometryViewDir ) ) ); vec3 lc = directLight.color;
    reflectedLight.directDiffuse += lc * nl * RECIPROCAL_PI * material.diffuseColor; if ( material.roughness < 0.75 ) reflectedLight.directSpecular += lc * nl * material.specularColor * min( ( sh + 2.0 ) * 0.04 * pow( nh, sh ), 30.0 );
    ${leaf ? 'float back = saturate( - dot( normal, directLight.direction ) ), th = saturate( dot( geometryViewDir, - directLight.direction ) ); th *= th; reflectedLight.directDiffuse += uLeaf * lc * material.diffuseColor * vec3( 1.25, 1.55, 0.45 ) * ( back * 0.65 + th * th * 1.2 ) * RECIPROCAL_PI;' : ''} }`)
  .replace('vec3 radiance = skyR( normalize( reflect( - geometryViewDir, normal ) * mat3( viewMatrix ) ), material.roughness );', 'vec3 radiance; { vec3 rr = normalize( reflect( - geometryViewDir, normal ) * mat3( viewMatrix ) ); if ( material.roughness < 0.6 ) radiance = skyR( rr, material.roughness ); else radiance = skyE( rr ) * RECIPROCAL_PI; }');
// indoors the light version skips the tiny scratches, but the wet pool deck stays wet
const MICRO_LITE = () => MICRO.replace(/if \( indoors\( gWP \) \) \{[\s\S]*?\n  \}\n/, '');
export function register(mat, ext = {}) {
  if (registered.has(mat)) return mat;
  registered.add(mat); mat._cards = !!(ext.leaf || ext.fur); mat.forceSinglePass = true; // glass seen from both sides would otherwise rebuild its settings twice a frame
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, U);
    let f = shader.fragmentShader;
    // cards (fur, feathers, hair) are lit with the normal of the body underneath, whichever side is seen
    if (ext.fur || ext.human?.kind === 'hair') f = f.replace('#include <normal_fragment_begin>', T3.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    const plain = QUAL.lite && !mat.isMeshPhysicalMaterial && (!ext.human || ext.human.kind === 'npc');
    if (ext.human && !plain) f = humanPatch(f, shader, ext.human);
    f = f.replace('#include <common>', '#include <common>\n' + WORLD).replace('#include <clipping_planes_fragment>', START(ext)).replace('#include <lights_fragment_end>', QUAL.lite ? GI(ext.planar).split('#ifdef USE_ENVMAP').join('#if 1').replace('#include <lights_fragment_end>', LITE_END) : GI(ext.planar));
    if (!ext.human && !ext.pom && !ext.leaf && !ext.fur) f = f.replace('#include <roughnessmap_fragment>', QUAL.lite ? MICRO_LITE() : MICRO);
    if (QUAL.lite) f = f.replace('#include <shadowmap_pars_fragment>', LITE_PARS).replace('#include <lights_fragment_begin>', plain ? PLAIN(ext.leaf || ext.fur) : LITE(ext.leaf || ext.human || ext.fur)).replace('#include <lights_fragment_maps>', '');
    else f = f.replace('#include <lights_fragment_begin>', LIGHTS(!ext.leaf && !ext.human && !ext.fur && !ext.flake));
    f = `#define USE_CSM 1\n#define CSM_CASCADES ${CASCADES}\n#define CSM_FADE\n` + f;
    if (plain) f = f.replace('#include <lights_physical_fragment>', PLAIN_MAT).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\nuniform float uLeaf;');
    else f = f.replace('#include <lights_physical_pars_fragment>', lightWrap(ext.leaf, ext.human));
    if (plain) f = slim(f, mat);
    if (ext.pom) f = pomPatch(f, shader, ext.pom);
    if (ext.flake) f = flakePatch(f, shader, ext.flake);
    if (ext.forged) f = forgedPatch(f, shader);
    if (ext.drops) f = dropsPatch(f); else if (!ext.human && !ext.fur && !ext.leaf) f = f.replace('#include <metalnessmap_fragment>', WETG).replace('#include <emissivemap_fragment>', RINGS);
    if (ext.epoxy) f = f.replace('  if ( uCauOn > 0.0 && gWP.x', EPOXY + '\n  if ( uCauOn > 0.0 && gWP.x');
    if (ext.sea) f = seaPatch(f); if (ext.sand) f = sandPatch(f);
    shader.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'x' + (QUAL.lite ? (mat.isMeshPhysicalMaterial ? 'p' : 'q') + ['normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'aoMap', 'emissiveMap', 'alphaMap'].map(k => (mat[k] && mat.map && mat[k].repeat.equals(mat.map.repeat) && mat[k].offset.equals(mat.map.offset) && mat[k].rotation === mat.map.rotation && mat[k].channel === mat.map.channel ? 1 : 0)).join('') : '') + (ext.leaf ? 'L' : '') + (ext.pom ? 'P' : '') + (ext.flake ? 'F' + (ext.flake.fade ? 'g' : '') : '') + (ext.forged ? 'K' : '') + (ext.human?.card ? 'c' : '') + (ext.fur ? 'U' : '') + (ext.hole ? 'H' : '') + (ext.wall ? 'W' : '') + (ext.planar ? 'R' : '') + (ext.drops ? 'D' : '') + (ext.sea ? 'S' : '') + (ext.sand ? 'N' : '') + (ext.epoxy ? 'E' : '') + (ext.human ? 'M' + ext.human.kind : '');
  return mat;
}

/* ---- people: subsurface skin, anisotropic hair, wet eyes ---- */
const HUMAN_LIGHT = /* glsl */`
  if ( gSkin > 0.01 ) { // light bleeds past the terminator, red travels furthest; ears and nostrils glow when backlit
    float nl = dot( geometryNormal, dl.direction ), c = saturate( nl ); vec3 w = vec3( 0.42, 0.16, 0.09 ), wr = saturate( ( nl + w ) / ( 1.0 + w ) ); wr *= wr; float thin = gThin * pow( saturate( dot( geometryViewDir, - normalize( dl.direction + geometryNormal * 0.35 ) ) ), 3.0 );
    reflectedLight.directDiffuse += gSkin * dl.color * material.diffuseColor * RECIPROCAL_PI * ( max( wr - c, vec3( 0.0 ) ) * 1.1 + thin * vec3( 1.6, 0.35, 0.15 ) );
    vec3 h = normalize( dl.direction + geometryViewDir ); // second, sharper oil lobe on top of the soft one
    reflectedLight.directSpecular += gSkin * dl.color * c * 0.028 * pow( saturate( dot( geometryNormal, h ) ), 90.0 ) * 8.0;
  }
  if ( gHair > 0.01 ) { // Kajiya-Kay / Marschner style twin highlights along the strand
    vec3 dn = normalize( ( viewMatrix * vec4( 0.0, -1.0, 0.0, 0.0 ) ).xyz ), t = normalize( dn - geometryNormal * dot( dn, geometryNormal ) + 1e-4 ), h = normalize( dl.direction + geometryViewDir );
    vec3 t1 = normalize( t + geometryNormal * ( gStrand * 0.9 - 0.12 ) ), t2 = normalize( t + geometryNormal * ( gStrand * 0.9 + 0.14 ) ); float a = dot( t1, h ), b = dot( t2, h ), s = smoothstep( - 0.35, 0.4, dot( geometryNormal, dl.direction ) );
    reflectedLight.directSpecular += gHair * dl.color * s * ( 0.035 * pow( sqrt( max( 1.0 - a * a, 0.0 ) ), 180.0 ) * vec3( 1.0, 0.98, 0.95 ) + 0.02 * pow( sqrt( max( 1.0 - b * b, 0.0 ) ), 40.0 ) * vec3( 0.55, 0.5, 0.52 ) );
  }`;
const poreTex = (() => { let t; return () => { if (t) return t; // cellular pore + fine crease normal map
  const N = 256, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4); let s = 99; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) { const cx = r() * N, cy = r() * N, w = 1.1 + r() * 1.7, a = .5 + r() * .5; for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) h[((cy + y + N | 0) % N) * N + (cx + x + N | 0) % N] -= a * Math.exp(-(x * x + y * y) / (w * w)); }
  for (let i = 0; i < 260; i++) { let x = r() * N, y = r() * N; const a = r() * 6.283; for (let k = 0; k < 16; k++) { h[((y + N | 0) % N) * N + (x + N | 0) % N] -= .35; x += Math.cos(a); y += Math.sin(a); } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = (a, b) => h[((b + N) % N) * N + (a + N) % N], i = (y * N + x) * 4; d[i] = 128 + Math.max(-120, Math.min(120, (g(x - 1, y) - g(x + 1, y)) * 60)); d[i + 1] = 128 + Math.max(-120, Math.min(120, (g(x, y - 1) - g(x, y + 1)) * 60)); d[i + 2] = 255; d[i + 3] = 255; }
  t = new T3.DataTexture(d, N, N); t.wrapS = t.wrapT = T3.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T3.LinearMipmapLinearFilter; t.magFilter = T3.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; }; })();
function humanPatch(f, shader, o) { // kind: head | hair | body | npc
  const head = o.kind === 'head'; Object.assign(shader.uniforms, o.u, { tPore: { value: poreTex() } });
  if (o.kind === 'body') shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBd;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vBd = position;');
  if (head) shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHd, vFl; attribute float _fl;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vHd = position.z; vFl = _fl;');
  if (o.kind === 'cloth') shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float _sway; uniform vec3 uCl[56]; uniform vec4 uClo;').replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
  if ( _sway > 0.0 && uClo.z > 0.0 ) { float a = fract( atan( position.x, 0.055 - position.y ) / 6.2831853 + 1.0 ) * 14.0, f = fract( a ), d = clamp( ( uClo.x - position.z ) / ( uClo.x - uClo.y ), 0.0, 1.0 ) * 4.0; int i = int( a ) % 14, k = ( i + 1 ) % 14, j = int( min( d, 3.999 ) ); d -= float( j ); f = f * f * ( 3.0 - 2.0 * f );
    vec3 o = mix( uCl[ i * 4 + j ], uCl[ k * 4 + j ], f ) * d; if ( j > 0 ) o += mix( uCl[ i * 4 + j - 1 ], uCl[ k * 4 + j - 1 ], f ) * ( 1.0 - d );
    mvPosition.xyz += ( viewMatrix * vec4( o * _sway, 0.0 ) ).xyz; gl_Position = projectionMatrix * mvPosition; }`);
  else if (o.sway) { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float _sway; uniform vec3 uSwayA, uSwayB; uniform float uTime;').replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
  { float s = _sway > 1.001 ? _sway - 1.002 : _sway; vec3 o = mix( uSwayA, uSwayB, s ) * s; o.xz += vec2( sin( uTime * 1.7 + position.z * 14.0 ), cos( uTime * 1.3 + position.x * 17.0 ) ) * 0.004 * s; mvPosition.xyz += ( viewMatrix * vec4( o, 0.0 ) ).xyz; gl_Position = projectionMatrix * mvPosition; }`); }
  f = f.replace('#include <common>', /* glsl */`#include <common>
  uniform sampler2D tPore; uniform float uWetMe; float gSkin = 0.0, gHair = 0.0, gEye = 0.0, gThin = 0.0, gStrand = 0.0;
  ${head || o.kind === 'hair' ? 'uniform vec3 uHair; vec3 dye( float l ) { return uHair * mix( 0.28, 1.35, smoothstep( 0.0, 0.16, l ) ); }' : ''} ${head ? 'uniform sampler2D tWr; uniform vec3 uWr, uTied; uniform vec4 uLip; varying float vHd, vFl; float gFl = 0.0; const vec3 SKINC = vec3( 0.52, 0.335, 0.25 );' : ''} ${o.kind === 'body' ? 'uniform vec3 uTop, uBot; uniform vec2 uTint; uniform vec4 uPat, uShoe; uniform float uTights; uniform vec3 uTied; varying vec3 vBd; float gCloth = 0.0;' : ''}`);
  if (head) f = f.replace('#include <map_fragment>', /* glsl */`
  vec2 eUv = vMapUv; float iris = 9.0;
  if ( vMapUv.x > 0.198 && vMapUv.x < 0.326 && vMapUv.y > 0.855 ) { // the iris sits behind the cornea: bend the view ray and walk to it
    vec2 q = ( vMapUv - vec2( 0.2622, 0.932 ) ) / 0.0195; iris = length( q );
    if ( iris < 1.25 ) { mat3 tb = getTangentFrame( - vViewPosition, normalize( vNormal ), vMapUv ); vec3 v = normalize( normalize( vViewPosition ) * tb ), r = refract( - v, vec3( 0.0, 0.0, 1.0 ), 1.0 / 1.376 ); eUv += r.xy / max( - r.z, 0.4 ) * 0.42 * smoothstep( 1.25, 0.55, iris ) * 0.0195; }
  }
  { vec4 c = textureGrad( map, eUv, dFdx( vMapUv ), dFdy( vMapUv ) ); if ( iris < 9.0 ) { c.rgb *= mix( 1.0, 0.45, smoothstep( 0.82, 1.0, iris ) * smoothstep( 1.3, 1.02, iris ) ); if ( iris < 0.95 ) c.rgb *= 1.35; } diffuseColor *= c; }`);
  if (o.kind === 'hair') f = f.replace('#include <map_fragment>', '#include <map_fragment>\n gHair = 1.0;' + (o.card ? ' diffuseColor.rgb = vec3( 0.04 + 0.075 * texture2D( tPore, vMapUv * vec2( 30.0, 2.0 ) ).r );' : '') + ' gStrand = ( diffuseColor.g * 14.0 + texture2D( tPore, vMapUv * vec2( 60.0, 3.0 ) ).r - 0.9 ) * 0.4; diffuseColor.rgb = dye( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ) * mix( 1.0, 0.55, uWetMe );'); // strands shadow each other, a full mirror of the room turns black hair brown
  if (head || o.kind === 'hair') f = f.replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
  { float hs = dot( reflectedLight.directSpecular, vec3( 0.333 ) ); hs = 0.05 * hs / ( hs + 0.16 ); vec3 is = vec3( dot( reflectedLight.indirectSpecular, vec3( 0.333 ) ) ) * vec3( 0.26, 0.27, 0.3 ); reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, is, gHair ); reflectedLight.directSpecular = mix( reflectedLight.directSpecular, hs * vec3( 0.94, 0.97, 1.06 ), gHair ); }
  #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= 1.0 - gHair; clearcoatSpecularDirect *= 1.0 - gHair;
  #endif`);
  if (o.kind === 'npc') f = f.replace('#include <map_fragment>', '#include <map_fragment>\n gSkin = smoothstep( 0.02, 0.08, diffuseColor.r - diffuseColor.b ) * smoothstep( 0.1, 0.25, diffuseColor.r );');
  if (o.kind === 'head' || o.kind === 'body') f = f.replace('#include <roughnessmap_fragment>', /* glsl */`
  vec4 pk = texture2D( roughnessMap, vRoughnessMapUv ); float roughnessFactor = roughness * pk.g; gSkin = pk.r;
  ${head ? /* glsl */`gEye = smoothstep( 0.85, 0.95, pk.b ); gHair = smoothstep( 0.55, 0.68, pk.b ) * ( 1.0 - gEye ) * step( pk.r, 0.6 ); if ( vFl < -0.5 ) { gHair = 1.0; gEye = 0.0; gSkin = 0.0; roughnessFactor = 0.5; diffuseColor.rgb = vec3( 0.035 + 0.075 * texture2D( tPore, vMapUv * vec2( 30.0, 2.0 ) ).r + 0.35 * min( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ), 0.12 ) ); } { float k = gHair * uTied.z * smoothstep( uTied.x, uTied.y, vHd ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.72, 0.52, 0.43 ), k ); gSkin = mix( gSkin, 0.85, k ); roughnessFactor = mix( roughnessFactor, 0.55, k ); gHair *= 1.0 - k;
    k = vFl > 0.9995 ? 1.0 : vFl * uTied.z * ( 1.0 - gEye ); diffuseColor.rgb = mix( diffuseColor.rgb, SKINC * ( 1.0 - 0.55 * max( vFl - 1.0, 0.0 ) ), k ); gSkin = mix( gSkin, 0.85, k ); roughnessFactor = mix( roughnessFactor, 0.55, k ); gHair *= 1.0 - k; gFl = k; } gStrand = ( diffuseColor.g * 14.0 + texture2D( tPore, vMapUv * vec2( 40.0, 4.0 ) ).r - 0.9 ) * 0.4; diffuseColor.rgb = mix( diffuseColor.rgb, dye( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), gHair ); { vec2 lp = ( vMapUv - vec2( 0.499, 0.411 ) ) / vec2( 0.054, 0.024 ), ck = ( vec2( abs( vMapUv.x - 0.5 ), vMapUv.y ) - vec2( 0.09, 0.35 ) ) / vec2( 0.045, 0.045 ); float red = smoothstep( 0.03, 0.12, diffuseColor.r - diffuseColor.g ), lipK = smoothstep( 1.0, 0.75, dot( lp, lp ) ); vec3 lc = uLip.rgb * ( 0.35 + dot( diffuseColor.rgb, vec3( 0.45 ) ) ); diffuseColor.rgb = mix( diffuseColor.rgb, lc, uLip.w * lipK * ( 0.55 + 0.45 * red ) ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.05, 0.72, 0.7 ), uLip.w * 0.5 * smoothstep( 1.0, 0.0, length( ck ) ) ); } gThin = gSkin * smoothstep( 0.16, 0.24, abs( vMapUv.x - 0.5 ) ) * 0.8;`
    : /* glsl */`{ float tp = smoothstep( 0.75, 0.95, pk.b ), bt = smoothstep( 0.35, 0.48, pk.b ) * ( 1.0 - tp ), l = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
      { float w = tp * uTied.z * smoothstep( 0.0, 0.05, vBd.y ) * smoothstep( 0.16, 0.05, l ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.19, 0.185, 0.185 ) * ( 0.8 + 1.2 * l ), w ); l = mix( l, 0.19, w ); } // the shadow of her long hair is painted on the scanned shirt diffuseColor.rgb = mix( diffuseColor.rgb, uTop * clamp( l * 4.6, 0.0, 1.5 ), tp * uTint.x ); diffuseColor.rgb = mix( diffuseColor.rgb, uBot * clamp( l * 9.0, 0.0, 1.7 ), bt * uTint.y );
      // outfits: 1 pyjama stars, 2 sailor stripes, 3 surf suit with colour blocks; uPat.yzw is the accent colour
      float hgt = vBd.z * 0.86 + 0.86, cl = max( tp * uTint.x, bt * uTint.y ), sh = 1.0 - max( tp, bt ); gCloth = cl; vec3 ac = uPat.yzw * clamp( l * 4.6 + 0.35 * bt, 0.45, 1.3 );
      if ( uPat.x > 0.5 && uPat.x < 1.5 ) { vec2 g = vMapUv * 34.0; g.x += 0.5 * mod( floor( g.y ), 2.0 ); vec2 q = fract( g ) - 0.5; float an = atan( q.y, q.x ), st = length( q ) * ( 1.0 + 0.32 * cos( an * 5.0 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, ac, cl * smoothstep( 0.2, 0.15, st ) ); }
      else if ( uPat.x > 1.5 && uPat.x < 2.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, ac, tp * smoothstep( 0.4, 0.46, abs( fract( hgt * 21.0 ) - 0.5 ) + 0.16 ) );
      else if ( uPat.x > 2.5 ) { float bl = max( smoothstep( 1.21, 1.215, hgt ) * tp, smoothstep( 0.012, 0.008, abs( hgt - 1.2 ) ) ); diffuseColor.rgb = mix( mix( diffuseColor.rgb, uBot * 0.42 + 0.004, cl * ( 1.0 - bl ) ), mix( uTop * 0.8, uPat.yzw, smoothstep( 0.014, 0.01, abs( hgt - 1.205 ) ) ), cl * bl ); roughnessFactor = mix( roughnessFactor, 0.42, cl ); }
      if ( uTights > 0.5 ) { float w = bt * smoothstep( 1.2, 1.1, hgt ); diffuseColor.rgb = mix( diffuseColor.rgb, uBot * 0.9 + 0.003, w ); gCloth = max( gCloth, w ); roughnessFactor = mix( roughnessFactor, 0.78, w ); }
      if ( hgt < 0.13 && sh > 0.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, uShoe.rgb * clamp( l * 2.0 + 0.4, 0.4, 1.2 ), uShoe.w * ( 1.0 - gSkin ) ); }`}
  { float dry = 1.0 - gSkin; roughnessFactor = mix( roughnessFactor, mix( 0.22, 0.3, dry ), uWetMe * ( 1.0 - gEye ) * 0.85 ); diffuseColor.rgb *= mix( 1.0, mix( 0.94, 0.5, dry ), uWetMe * ( 1.0 - gEye ) ); }`);
  if (o.kind !== 'hair' && o.kind !== 'cloth') f = f.replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
  { vec2 pu = vMapUv * ${head ? '34.0' : '46.0'}; float px = length( fwidth( pu ) ); vec3 p = texture2D( tPore, pu ).xyz * 2.0 - 1.0; mat3 tb = getTangentFrame( - vViewPosition, normalize( vNormal ), vMapUv ); // micro normals: pores and fine creases
    ${head ? 'normal = normalize( mix( normal, nonPerturbedNormal, gFl ) );' : ''} float k = gSkin * smoothstep( 0.35, 0.02, px ) * 0.34; vec2 w = p.xy * k;
    ${head ? /* glsl */`if ( dot( uWr, vec3( 1.0 ) ) > 0.01 ) { vec2 e = vec2( 1.0 / 512.0, 0.0 ); w += vec2( dot( texture2D( tWr, vMapUv + e ).rgb - texture2D( tWr, vMapUv - e ).rgb, uWr ), dot( texture2D( tWr, vMapUv + e.yx ).rgb - texture2D( tWr, vMapUv - e.yx ).rgb, uWr ) ) * 0.9; } // wrinkle maps driven by the facial rig` : ''}
    ${o.kind === 'body' ? 'if ( uPat.x > 2.5 || uTights > 0.5 ) normal = normalize( mix( normal, normalize( vNormal ), 0.7 * gCloth ) );' : ''} normal = normalize( normal + tb * vec3( w, 0.0 ) ); }`);
  if (head) f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= gEye; material.clearcoatRoughness = 0.03;');
  return f;
}

/* ---- parallax occlusion mapping ---- */
function pomPatch(f, shader, o) {
  shader.uniforms.pomMap = { value: o.map };
  shader.uniforms.pomDepth = { value: o.depth };      // metres
  shader.uniforms.pomPerM = { value: o.perMetre };    // uv units per metre
  shader.uniforms.pomMacro = { value: o.macro || 0 };
  f = f.replace('#include <map_pars_fragment>', /* glsl */`#include <map_pars_fragment>
  uniform sampler2D pomMap; uniform float pomDepth, pomPerM, pomMacro, uPom;
  vec2 gUv, gDx, gDy;
  float pomH( vec2 uv ) { return 1.0 - textureGrad( pomMap, uv, gDx, gDy ).r; }
  float mHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float mNoise( vec2 p ) { vec2 i = floor( p ), u = fract( p ); u = u * u * ( 3.0 - 2.0 * u );
    return mix( mix( mHash( i ), mHash( i + vec2( 1, 0 ) ), u.x ), mix( mHash( i + vec2( 0, 1 ) ), mHash( i + 1.0 ), u.x ), u.y ); }`);
  const swap = (chunk, tex, uv) => T3.ShaderChunk[chunk].split(`texture2D( ${tex}, ${uv} )`).join(`textureGrad( ${tex}, gUv, gDx, gDy )`);
  f = f.replace('#include <map_fragment>', /* glsl */`
  gUv = vMapUv; gDx = dFdx( vMapUv ); gDy = dFdy( vMapUv );
  {
    float fade = uPom * smoothstep( 45.0, 25.0, vViewPosition.z );
    if ( fade > 0.0 ) {
      mat3 tb = getTangentFrame( - vViewPosition, normalize( vNormal ), vMapUv );
      vec3 vt = normalize( normalize( vViewPosition ) * tb );
      vt.z = max( abs( vt.z ), 0.12 );
      float n = floor( mix( 30.0, 9.0, vt.z ) );
      vec2 stepUv = - vt.xy / vt.z * pomDepth * pomPerM * fade / n;
      float layer = 0.0, dl = 1.0 / n, h = pomH( gUv ), ph = h; vec2 uv = gUv;
      for ( int i = 0; i < 32; i ++ ) {
        if ( layer >= h || float( i ) >= n ) break;
        ph = h - layer; uv += stepUv; layer += dl; h = pomH( uv );
      }
      float after = h - layer, w = clamp( after / ( after - ph + 1e-5 ), 0.0, 1.0 );
      gUv = uv - stepUv * w; layer -= dl * w;
      // short march towards the sun so mortar lines and pebbles shadow themselves
      vec3 lt = normalize( uSunV * tb );
      if ( lt.z > 0.05 ) {
        vec2 ls = lt.xy / lt.z * pomDepth * pomPerM * layer / 6.0; float occ = 0.0;
        for ( int i = 1; i <= 5; i ++ ) { float l = layer * ( 1.0 - float( i ) / 6.0 ); occ = max( occ, l - pomH( gUv + ls * float( i ) ) ); }
        gSelfShadow = 1.0 - fade * saturate( occ * 5.0 ) * 0.75;
      }
    }
  }
  ${swap('map_fragment', 'map', 'vMapUv')}
  if ( pomMacro > 0.0 ) {
    float m = mNoise( vMapUv * 0.13 ) * 0.6 + mNoise( vMapUv * 0.47 + 7.0 ) * 0.4;
    diffuseColor.rgb *= mix( vec3( 1.0 ), mix( vec3( 0.62, 0.72, 0.55 ), vec3( 1.25, 1.18, 0.95 ), m ), pomMacro );
  }`);
  f = f.replace('#include <roughnessmap_fragment>', swap('roughnessmap_fragment', 'roughnessMap', 'vRoughnessMapUv'));
  f = f.replace('#include <normal_fragment_maps>', swap('normal_fragment_maps', 'normalMap', 'vNormalMapUv'));
  // lighting helpers must be declared before the map chunk uses them: they are, both live above main()
  return f;
}

/* ---- carbon parts: gloss black over a fine twill weave that only shows up close and melts into plain black with distance ---- */
function forgedPatch(f, shader) {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFC = position;');
  f = f.replace('#include <common>', '#include <common>\nvarying vec3 vFC;').replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  { vec2 p = vec2( vFC.x + vFC.y * 0.71, vFC.z + vFC.y * 0.63 ) * 150.0; float px = max( length( dFdx( p ) ), length( dFdy( p ) ) ), k = smoothstep( 0.45, 0.12, px );
    vec2 c = floor( p ), q = fract( p ) - 0.5; float over = step( 1.5, mod( c.x + c.y, 4.0 ) ), t = over > 0.5 ? q.x : q.y; diffuseColor.rgb = vec3( 0.0135 + k * ( 0.011 * ( over - 0.5 ) + 0.006 * ( 0.5 - 2.0 * t * t ) ) ); }`);
  return f;
}

/* ---- metallic flake in the car paint: single bright grains, the mirror itself stays smooth ---- */
function flakePatch(f, shader, o) {
  shader.uniforms.flakeScale = { value: o.scale || 950 };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFlakeP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlakeP = position;');
  f = f.replace('#include <common>', /* glsl */`#include <common>
  varying vec3 vFlakeP; uniform float flakeScale, uFlake;
  vec3 fHash( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
  float gFlake = 0.0;`);
  if (o.fade) { Object.assign(shader.uniforms, o.fade); f = f.replace('uniform float flakeScale, uFlake;', 'uniform float flakeScale, uFlake, uFade; uniform vec3 uGB;').replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  { float gy = vFlakeP.y + 0.05 * sin( vFlakeP.z * 1.4 + 0.6 ); diffuseColor.rgb = mix( diffuseColor.rgb, uGB, uFade * smoothstep( 0.42, 0.8, gy ) ); } // colour at the sills, black at the shoulders`); }
  f = f.replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
  {
    vec3 fp = vFlakeP * flakeScale; float px = max( length( dFdx( fp ) ), length( dFdy( fp ) ) );
    for ( int o = 0; o < 2; o ++ ) {
      float s = o == 0 ? 1.0 : 0.37; vec3 h = fHash( floor( fp * s ) + float( o ) * 17.0 );
      float vis = uFlake * smoothstep( 2.4, 0.5, px * s );
      float on = step( 0.45, h.z );
      gFlake += vis * on * step( 0.955, fract( h.x * 7.0 + h.y * 3.0 ) );
    }
  }`);
  f = f.replace('#include <lights_physical_fragment>', /* glsl */`#include <lights_physical_fragment>
  material.specularColor = mix( material.specularColor, vec3( 1.0 ), saturate( gFlake ) * 0.45 );
  material.roughness = mix( material.roughness, 0.16, saturate( gFlake ) );`);
  return f;
}

/* ---- THREE namespace whose standard materials register themselves ---- */
class Std extends T3.MeshStandardMaterial { constructor(p) { super(p); register(this); } }
class Phy extends T3.MeshPhysicalMaterial { constructor(p) { super(p); register(this); } }
export const THREE = { ...T3, MeshStandardMaterial: Std, MeshPhysicalMaterial: Phy };

const loader = new T3.TextureLoader();
const cache = {};
export const scanned = {}; // compressed town textures, filled by the asset loader
export function scanTex(name, srgb) {
  if (scanned[name]) return scanned[name];
  if (cache[name]) return cache[name];
  const src = `assets/tex/${name}.webp`, t = loader.load(src, undefined, undefined, () => again(0)), again = i => { if (i < 6) setTimeout(() => loader.load(src + '?r=' + i, n => { t.image = n.image; t.needsUpdate = true; }, undefined, () => again(i + 1)), pause(i)); };
  t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = QUAL.lite ? 4 : 8;
  if (srgb) t.colorSpace = T3.SRGBColorSpace;
  return cache[name] = t;
}
// scanned surface; geometry must carry uvs in units of `size` metres
export function scanMat(name, size, depth, o = {}) {
  const m = new T3.MeshStandardMaterial({
    map: scanTex(name + '_diff', true), normalMap: scanTex(name + '_nor'), roughnessMap: scanTex(name + '_rough'),
    roughness: 1, color: o.color ?? 0xffffff, side: o.side ?? T3.FrontSide, vertexColors: !!o.vertexColors,
  });
  m.userData.size = size;
  if (o.flat || QUAL.low) { m.normalScale.setScalar(o.normal ?? 1); return register(m, { hole: o.hole, wall: o.wall, planar: o.planar }); }
  return register(m, { hole: o.hole, pom: { map: scanTex(name + '_disp'), depth, perMetre: 1 / size, macro: o.macro } });
}
// glossy car paint without a second clearcoat layer: smooth metal that mirrors the sky map made at the start (or the garage). finish: 0 metallic, 1 chrome-like, 2 solid gloss, 3 matte
export function finish(m, fin = 0) { m.metalness = [.72, .92, .08, .1][fin]; m.roughness = [.12, .08, .05, .62][fin]; }
export function paintMat(color, o = {}) {
  const m = new T3.MeshStandardMaterial({ color }); finish(m);
  return register(m, { flake: { fade: o.fade } });
}
