// Fountain jets: every drop flies its own arc on the graphics card, so a fountain costs one draw call and no work per frame.
import * as T from 'three';
import { gfx, scene } from './gfx.js';
import { QUAL } from './materials.js';

const all = [];
// j = {x, y, z, h height, r how far it falls from the nozzle, a direction (none = all around), n drops, hue 0..1}
export function jets(list, o = {}) {
  const k = QUAL.low ? .5 : 1, P = [], V = [], S = []; for (const j of list) { const n = Math.round((j.n || 90) * k), v = Math.sqrt(2 * 9.8 * j.h), t = 2 * v / 9.8; for (let i = 0; i < n; i++) { const a = j.a ?? Math.random() * 6.283, s = (j.r || .4) / t * (j.a === undefined ? .5 + Math.random() * .6 : .94 + Math.random() * .12), w = (Math.random() - .5) * .12; P.push(j.x + (Math.random() - .5) * .05, j.y, j.z + (Math.random() - .5) * .05); V.push(Math.sin(a) * s + w, v * (.93 + Math.random() * .09), Math.cos(a) * s + w); S.push(Math.random(), j.hue ?? .55, j.beat || 0); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('vel', new T.Float32BufferAttribute(V, 3)); g.setAttribute('seed', new T.Float32BufferAttribute(S, 3)); g.computeBoundingSphere(); g.boundingSphere.radius += 5;
  const u = { time: gfx.uTime, dark: { value: 0 }, px: { value: 400 } }, m = new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: `attribute vec3 vel, seed; uniform float time, px, dark; varying vec3 col; varying float al;
    void main(){ float hop = seed.z > 0. ? .35 + .65 * pow( .5 + .5 * sin( time * 1.3 + seed.z * 6.283 ), 1.5 ) : 1.; vec3 v = vel * vec3( 1., sqrt( hop ), 1. ); float T = 2. * v.y / 9.8, t = fract( time / T + seed.x ) * T; vec3 p = position + v * t; p.y -= 4.9 * t * t; vec4 q = viewMatrix * modelMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * q; gl_PointSize = clamp( px * .055 * ( .7 + .6 * seed.x ) / -q.z, 1., 22. );
      float h = seed.y + .1 * sin( time * .25 ); vec3 c = clamp( abs( mod( h * 6. + vec3( 0., 4., 2. ), 6. ) - 3. ) - 1., 0., 1. ); col = mix( vec3( .8, .9, .96 ), mix( vec3( 1. ), c, .62 ) * 1.7, dark ); al = mix( .5, .75, dark ) * smoothstep( 0., .06, t / T ); }`,
    fragmentShader: 'varying vec3 col; varying float al; void main(){ float d = length( gl_PointCoord - .5 ); if ( d > .5 ) discard; gl_FragColor = vec4( col, al * smoothstep( .5, .12, d ) ); }' });
  const p = new T.Points(g, m); p.matrixAutoUpdate = false; (o.parent || scene).add(p); all.push(u); return p;
}
export function updateJets(night) { const h = gfx.renderH || innerHeight * Math.min(devicePixelRatio, 2) * (gfx.scale || 1); for (const u of all) { u.dark.value = night; u.px.value = h; } }
