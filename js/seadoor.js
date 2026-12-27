// The way down: choose who comes along, then dive. The undersea world itself (js/sea.js and its models) is only fetched on the first dive.
import * as T from 'three';
import { ic } from './icons.js';
import { ui, tile } from './ui.js';
import { save, keep } from './save.js';
import { scene } from './gfx.js';
import { register } from './materials.js';
import { F1 } from './mansion.js';

const WHO = [['leka', 'Leka', 'user-round'], ['moe', 'Moe', 'user-round'], ['az', 'Azooz', 'smile'], ['Lexi', 'Lexi', 'dog'], ['Luna', 'Luna', 'cat'], ['Hop', 'Hop', 'rabbit'], ['Shelly', 'Shelly', 'turtle'], ['Nugget', 'Nugget', 'squirrel']], MOST = 4;
export function makeDoor(G) {
  const { say, items, me } = G; let sea = null, busy = false; const Q = save.sea; Q.with = Q.with.filter(id => WHO.some(w => w[0] === id)).slice(0, MOST);
  const panel = { id: 'dive', title: 'Under the sea', body: () => `<p class="note">A bubble is waiting. Everybody gets a glass helmet with their own air. Who is coming along?</p><div class="row" style="margin-bottom:12px"><button class="main" data-a="dive">${ic('bubbles')}Dive in</button></div><div class="tiles">${WHO.map(([id, n, i]) => tile(i, n, '', 'who', id, { on: Q.with.includes(id) })).join('')}</div><p class="note">Up to ${MOST} companions. The first dive downloads about 5 MB, after that it opens quickly.</p>`,
    on(a, v) { if (a === 'who') { if (Q.with.includes(v)) Q.with = Q.with.filter(w => w !== v); else if (Q.with.length >= MOST) return say('the bubble is full. leave somebody at home first'); else Q.with = [...Q.with, v]; keep(); ui.refresh(); } else if (a === 'dive') { ui.close(); dive(); } } };
  async function dive() { if (busy || G.away) return; busy = true; try { sea ??= (await import('./sea.js')).makeSea(G); G.sea = sea; await sea.enter(); } catch (e) { console.error(e); say('the sea is out of reach right now. check the connection and try again'); } busy = false; }
  const press = () => { if (busy || G.busy) return; if (G.away) return G.away.home(); if (G.driving) return say('park first, then dive'); if (G.scoot) return say('hop off the scooter first'); if (me.swim) return say('climb out of the pool first, this needs a proper dive'); if (G.jobs?.job) return say('finish your job first, or put it away for later'); ui.show(panel); };
  const b = document.getElementById('bSea'); b.onclick = press;
  // the glass bubble on its shell beside the terrace pool
  const g = new T.Group(), shell = new T.Mesh(new T.SphereGeometry(.42, 32, 12, 0, 6.2832, 0, 1.2), register(new T.MeshStandardMaterial({ color: 0xf0cdbf, roughness: .42 }))), orb = new T.Mesh(new T.SphereGeometry(.36, 32, 24), register(new T.MeshStandardMaterial({ color: 0x9fe6ea, roughness: .06, metalness: .1, transparent: true, opacity: .42, depthWrite: false }))); { const p = shell.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + .05 * Math.cos(a * 14); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } shell.geometry.computeVertexNormals(); } shell.scale.y = .42; shell.rotation.x = Math.PI; shell.position.y = .19; shell.castShadow = true; orb.position.y = .5; g.add(shell, orb); const X = 27, Z = 6.6; g.position.set(X, F1, Z); scene.add(g); G.freeSpot = g;
  items.push({ x: X, z: Z, y: F1, r: 1.7, bias: .3, label: () => 'bubbles|step into the bubble', fn: press });
  return { press, dive };
}
