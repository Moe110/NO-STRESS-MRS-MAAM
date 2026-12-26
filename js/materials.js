// Material extensions: cascaded shadows on everything, plus parallax occlusion
// mapping, metallic-flake clearcoat paint and translucent leaves.
import * as T3 from 'three';

export const CASCADES = 3;
export const U = {
  CSM_cascades: { value: Array.from({ length: CASCADES }, () => new T3.Vector2()) },
  cameraNear: { value: 0.1 },
  shadowFar: { value: 150 },
  uSunV: { value: new T3.Vector3(0, 1, 0) },
  uPom: { value: 1 },
  uFlake: { value: 1 },
  uLeaf: { value: 1 },
};

const ARGS = 'const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight';

const lightWrap = leaf => /* glsl */`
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
}
#undef RE_Direct
#define RE_Direct RE_Direct_Ext
`;

const registered = new WeakSet();
export function register(mat, ext = {}) {
  if (registered.has(mat)) return mat;
  registered.add(mat);
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, U);
    let f = shader.fragmentShader;
    f = `#define USE_CSM 1\n#define CSM_CASCADES ${CASCADES}\n#define CSM_FADE\n` + f;
    f = f.replace('#include <lights_physical_pars_fragment>', lightWrap(ext.leaf));
    if (ext.pom) f = pomPatch(f, shader, ext.pom);
    if (ext.flake) f = flakePatch(f, shader, ext.flake);
    shader.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'x' + (ext.leaf ? 'L' : '') + (ext.pom ? 'P' : '') + (ext.flake ? 'F' : '');
  return mat;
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

/* ---- metallic flake under clearcoat ---- */
function flakePatch(f, shader, o) {
  shader.uniforms.flakeScale = { value: o.scale || 950 };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFlakeP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlakeP = position;');
  f = f.replace('#include <common>', /* glsl */`#include <common>
  varying vec3 vFlakeP; uniform float flakeScale, uFlake;
  vec3 fHash( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
  float gFlake = 0.0;`);
  // only the base layer is disturbed; clearcoatNormal is computed separately and stays mirror smooth
  f = f.replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
  {
    vec3 fp = vFlakeP * flakeScale; float px = max( length( dFdx( fp ) ), length( dFdy( fp ) ) );
    for ( int o = 0; o < 2; o ++ ) {
      float s = o == 0 ? 1.0 : 0.37; vec3 h = fHash( floor( fp * s ) + float( o ) * 17.0 );
      float vis = uFlake * smoothstep( 2.4, 0.5, px * s );
      float on = step( 0.45, h.z );
      normal = normalize( normal + ( h - 0.5 ) * vec3( 1.0, 1.0, 0.6 ) * 0.3 * vis * on );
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
export function scanTex(name, srgb) {
  if (cache[name]) return cache[name];
  const t = loader.load(`assets/tex/${name}.webp`);
  t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 8;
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
  return register(m, { pom: { map: scanTex(name + '_disp'), depth, perMetre: 1 / size, macro: o.macro } });
}
export function paintMat(color) {
  return register(new T3.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.02 }), { flake: {} });
}
