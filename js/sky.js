// Time of day and weather: a moving sun, tinted sky dome, golden hour, stars, rain, and the light levels that follow from them.
import * as T from 'three';
import { scene, gfx, renderer } from './gfx.js';
import { U, QUAL } from './materials.js';
import { mansionLight } from './mansion.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t, R = Math.random;
export const sky = { hour: 10, day: 1, rate: 1 / 60, rain: 0, wet: 0, preset: 'live', lamps: 1, night: 0, warm: 0, flash: 0 }; // rate: game hours per second
const S = gfx.skies, D0 = S.day.dir.clone(), azD = Math.atan2(D0.z, D0.x), elD = D0.y, C = (...a) => new T.Color(...a), sun = new T.Vector3(), col = C(), c1 = C(), c2 = C(), fog = C();
const uni = { day: { value: S.day.bg }, ngt: { value: S.night.bg }, n: { value: 0 }, warm: { value: 0 }, over: { value: 0 }, sd: { value: new T.Vector3() }, rot: { value: 0 }, t: { value: 0 }, dayI: { value: .95 }, fl: { value: 0 } };
const dome = new T.Mesh(new T.SphereGeometry(10, 24, 16), new T.ShaderMaterial({ uniforms: uni, side: T.BackSide, depthWrite: false, toneMapped: false,
  vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1. ); gl_Position = p.xyww; gl_Position.z *= .99999; }',
  fragmentShader: /* glsl */`varying vec3 d; uniform sampler2D day, ngt; uniform float n, warm, over, rot, t, dayI, fl; uniform vec3 sd;
  float h( vec3 p ){ return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
  vec2 eq( vec3 v ){ return vec2( atan( v.z, v.x ) * .1591549 + .5, asin( clamp( v.y, - 1., 1. ) ) * .3183099 + .5 ); }
  void main(){ vec3 v = normalize( d ); float c = cos( rot ), s = sin( rot ); vec3 r = vec3( c * v.x + s * v.z, v.y, c * v.z - s * v.x ); vec2 u = eq( r ), un = eq( v );
    vec3 a = textureGrad( day, u, vec2( .001, 0. ), vec2( 0., .001 ) ).rgb * dayI; float mu = max( dot( v, sd ), 0. ), lum = dot( min( a, vec3( 2.2 ) ), vec3( .3, .59, .11 ) ), up = clamp( v.y, 0., 1. );
    float cloud = smoothstep( .0, .5, 1. - ( a.b - a.r ) / max( a.b, .05 ) ); // whiteness of the scanned sky marks its clouds
    vec3 gold = mix( vec3( 1.5, .62, .22 ), vec3( .34, .36, .62 ), smoothstep( .0, .55, up ) ) * ( .45 + .75 * pow( mu, 3. ) ) + vec3( 1.9, .75, .3 ) * cloud * ( .16 + .8 * pow( mu, 2.5 ) ) * smoothstep( .9, .1, up );
    a = mix( a, gold, warm * .92 ); a += vec3( 1., .55, .25 ) * warm * ( pow( mu, 40. ) * 1.4 + smoothstep( .99955, .9998, mu ) * 18. );
    vec3 g = mix( vec3( .46, .5, .55 ), vec3( .25, .29, .34 ), up ) * ( .75 + .5 * smoothstep( .2, 1.4, lum ) ); a = mix( a, g * mix( 1., .7, warm ), over );
    if ( n < .001 ) { gl_FragColor = vec4( a + fl * .6, 1. ); return; }
    vec3 b = textureGrad( ngt, un, vec2( .001, 0. ), vec2( 0., .001 ) ).rgb * .35; float lb = dot( b, vec3( .3, .59, .11 ) ); b = mix( b * vec3( .55, .74, 1.2 ) / ( 1. + lb * 7. ), b, smoothstep( 1.75, 2.05, lb ) ); /* a deeper night, the moon keeps its glow */ vec3 q = v * 190., id = floor( q ), f = fract( q ) - .5; float st = step( .9972, h( id ) ) * smoothstep( .38, .0, length( f ) ) * ( .5 + .5 * sin( t * ( 1. + 3. * h( id + 3. ) ) + h( id + 7. ) * 40. ) ) * smoothstep( .02, .3, v.y );
    b += st * mix( vec3( 1., .8, .6 ), vec3( .7, .85, 1. ), h( id + 1. ) ) * 1.7 * ( 1. - over ); b = mix( b, vec3( .028, .033, .045 ), over * .9 );
    gl_FragColor = vec4( mix( a, b, n ) + fl * .6, 1. ); }` }));
dome.frustumCulled = false; dome.renderOrder = QUAL.lite ? 50 : -10; /* weak chips draw it last, so only the visible sky is coloured in */ scene.add(dome); scene.background = null; renderer.setClearColor(0x000000, 1);

/* ---- rain: streaks that wrap around the camera and stop at the roof ---- */
const NR = QUAL.lite ? 700 : 2200, rg = new T.BufferGeometry(), rp = new Float32Array(NR * 6), re = new Float32Array(NR * 2); for (let i = 0; i < NR; i++) { const x = R() * 30, y = R() * 14, z = R() * 30; rp.set([x, y, z, x, y, z], i * 6); re[i * 2 + 1] = 1; } rg.setAttribute('position', new T.BufferAttribute(rp, 3)); rg.setAttribute('e', new T.BufferAttribute(re, 1));
const rainU = { t: { value: 0 }, k: { value: 0 }, c: { value: new T.Color() } }, rainL = new T.LineSegments(rg, new T.ShaderMaterial({ uniforms: rainU, transparent: true, depthWrite: false, vertexShader: `attribute float e; uniform float t; varying float a; void main(){ vec3 p = position; p.y -= t * ( 9. + fract( position.x * 7.3 ) * 3. ); p.x += t * .9; vec3 o = cameraPosition - vec3( 15., 5., 15. ); p = o + mod( p - o, vec3( 30., 14., 30. ) ); bool roof = p.x > -46.4 && p.x < 46.4 && p.z > -7.4 && p.z < 14.4 && p.y < 3.6 || abs( p.x ) < 22.5 && p.z > -13.4 && p.z < 5.5 && p.y < 12. || p.x > -73.4 && p.x < -46.6 && p.z > -15.4 && p.z < 17.4 && p.y < 4.6; p += vec3( -.03, .34, 0. ) * e; a = roof || p.y < 0. ? 0. : smoothstep( 15., 6., distance( p.xz, cameraPosition.xz ) ) * smoothstep( .4, 1.4, distance( p, cameraPosition ) ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. ); }`, fragmentShader: 'uniform vec3 c; uniform float k; varying float a; void main(){ gl_FragColor = vec4( c, a * k * .34 ); }' })); rainL.frustumCulled = false; rainL.visible = false; rainL.renderOrder = 3; scene.add(rainL);

/* ---- everything that depends on the hour ---- */
let lastKey = '', lampK = 1, relitAt = -9, wasNight = null; export const listeners = [];
function apply(force) {
  const h = sky.hour, a = (h - 6) / 13.4 * Math.PI, e = h > 6 && h < 19.4 ? Math.sin(a) : -Math.min(1, (h >= 19.4 ? h - 19.4 : 6 - h) * .5), el = e > 0 ? e * elD : e * .5, over = sky.over, n = ss(.03, -.12, el), warm = Math.exp(-(((el - .1) / .1) ** 2)) * (1 - over * .75); sky.night = n; sky.warm = warm;
  const az = azD + (h - 13.2) * -.13, ch = Math.sqrt(Math.max(0, 1 - Math.max(el, .03) ** 2)); sun.set(Math.cos(az) * ch, Math.max(el, .03), Math.sin(az) * ch);
  const moon = n > .5, dir = moon ? S.night.dir : sun, I = moon ? .42 * ss(.5, 1, n) * (1 - over * .8) : 4.6 * ss(-.02, .2, el) * (1 - over * .93); col.set(moon ? 0x9fb8ff : 0xffe2b8); if (!moon) col.lerp(c1.set(0xff7a2e), warm * .85);
  uni.n.value = n; uni.warm.value = warm; uni.over.value = over; uni.sd.value.copy(sun); uni.rot.value = -(az - azD); uni.dayI.value = .95 * mix(1, .5, n);
  fog.set(0x9dbde0).lerp(c1.set(0xe09a6a), warm * .7).lerp(c1.set(0x8b959e), over * .85).lerp(c2.set(0x0a0f1e), n); const env = mix(mix(1.15, .72, warm), .35, n) * mix(1, .62, over * (1 - n));
  gfx.setSky({ dir, col, I, env, night: moon, hemi: mix(.7, .14, n) * mix(1, 1.15, over), hemiC: c2.set(0xfff6ea).lerp(c1.set(0xffb27a), warm * .7), fog, fogFar: mix(620, 260, over), sky: c1.set(0x9dbde0).lerp(fog, .6).multiplyScalar(mix(1, .25, n)), expo: mix(mix(1.15, 1.32, warm), 1.6, n) * mix(1, 1.18, over * (1 - n)), expoIn: mix(1.5, 1.6, n) });
  gfx.dark = n > .3 || over > .8 && el < .2 || el < .05; U.uRain.value = sky.wet; gfx.phase = Math.round(n * 4) + '|' + Math.round(warm * 3) + '|' + Math.round(over * 2);
  // indoor light: skylight fades, lamps take over
  const ks = mix(mix(4.8, 3.1, warm) * mix(1, .3, over), .12, n), kl = mix(1.1 + over * 1.3, 4.2, n) * mix(.45, 1, sky.lamps), t = [mix(mix(1, 1.25, warm), .55, n), mix(mix(1, .82, warm), .75, n), mix(mix(1, .55, warm), 1.35, n)], amb = mix(.26, .16, n) * mix(1, .8, over);
  U.uUpD.value.set(...t).multiplyScalar(ks * .24 + amb); U.uUpL.value.set(1, .8, .6).multiplyScalar(kl * .3); mansionLight(clamp(n + warm * .75 + over * .3 * (1 - n), 0, 1));
  if (moon !== wasNight) { wasNight = moon; listeners.forEach(f => f(moon)); }
}
sky.over = 0; let tick = 0, thunder = 14;
sky.set = (h, force = true) => { sky.hour = ((h % 24) + 24) % 24; apply(force); };
sky.refresh = () => apply(true);
sky.update = (dt, frozen) => { if (!frozen) { sky.hour += dt * sky.rate; if (sky.hour >= 24) { sky.hour -= 24; sky.day++; sky.onDay?.(); } } const g = sky.rain; const k = 1 - Math.exp(-dt * .9); sky.over += (g - sky.over) * k; sky.wet += (g - sky.wet) * (1 - Math.exp(-dt * (g ? .7 : .12))); if (sky.wet < .004) sky.wet = 0; uni.t.value = gfx.t; rainU.t.value = gfx.t; rainU.k.value = sky.over; rainL.visible = sky.over > .05; rainU.c.value.setScalar(sky.night > .5 ? .22 : .8);
  sky.flash *= Math.exp(-dt * 5); if (g && (thunder -= dt) < 0) { thunder = 24 + R() * 40; sky.flash = sky.night > .3 ? 1 : .35; sky.onThunder?.(); } uni.fl.value = sky.flash * (R() < .7 ? 1 : .3); if ((tick -= dt) < 0) { tick = .12; apply(false); } };
sky.label = () => { const m = Math.floor(sky.hour * 6) * 10, h = Math.floor(m / 60) % 24; return (h % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (h < 12 ? ' am' : ' pm'); };
