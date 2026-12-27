// What the world sounds like around her: footsteps that know the floor, landings, doors, shop bells, birdsong and the taps of the interface.
import { camera, gfx } from './gfx.js';
import { sky } from './sky.js';
import { sfx, listen, preload, ui as click } from './audio.js';
import { F1, F2, roomAt2 } from './mansion.js';
import { onPier, isGrass, SEA } from './city.js';
import { inPool } from './pool.js';
import { POOL } from './materials.js';

const R = Math.random, FLOOR = { foyer: 'marble', salon: 'wood', dining: 'wood', chef: 'marble', music: 'wood', master: 'wood', ensuite: 'marble', closet: 'wood', beauty: 'wood' };
// carpets: middle, size and floor; the edges are also what clumsy feet find
export const RUGS = [[-15, -9.8, 5.4, 4.2, F1], [14.1, .1, 7.7, 4.5, F1], [14, 1.2, 5, 4.2, F2], [11.4, -8.4, 1.8, .8, F2], [-14, 1.6, 4.6, 3, F2], [-9, -8.6, 3.4, 2.6, F2]];
export const rugAt = (x, z, y) => RUGS.findIndex(r => Math.abs(x - r[0]) < r[2] / 2 && Math.abs(z - r[1]) < r[3] / 2 && Math.abs(y - r[4]) < .6);
export function surface(G, x, y, z) {
  if (inPool(x, z)) return 'water'; const rm = roomAt2(x, y, z); if (rm) return rugAt(x, z, y) >= 0 ? 'carpet' : FLOOR[rm[0]] || 'marble'; if (y > 2.6 && z < 30) return 'stone';
  if (x > 214 && z > SEA.z0 && z < SEA.z1) return onPier(x, z) ? 'wood' : x > SEA.shore - 3.5 ? 'water' : 'sand'; const s = G.shopAt?.(x, z); if (s && y < 2.6) return /pixel|kumo|trattoria|maths/i.test(s.name) ? 'wood' : 'marble'; return y < 1.2 && isGrass(x, z) ? 'grass' : 'stone';
}
const LOUD = { marble: .5, wood: .5, carpet: .42, stone: .42, grass: .34, sand: .3, water: .5 };
export function makeSteps(G) {
  const { P, me } = G, feet = [me.B.L_Foot, me.B.R_Foot].map(b => ({ b, lo: .1, up: false, t: 0 })); let room = null, shop = null, bird = 3, first = true;
  setTimeout(preload, 1500);
  // every button answers with a soft tap; the stick, the pedals and the horn have their own feel
  document.addEventListener('click', e => { const b = e.target.closest?.('button,[data-a]'); if (b && !b.closest('#move,.pedals,#game canvas') && b.type !== 'range') click('tap'); }, true);
  G.surface = (x = P.x, y = P.y, z = P.z) => surface(G, x, y, z);
  G.landSound = v => { const s = G.surface(); sfx('step_' + s, { v: LOUD[s] * (1 + v * .8), rate: .8, wet: s === 'marble' ? .3 : 0 }); sfx('step_' + s, { v: LOUD[s] * .8, rate: .92, delay: .045 }); };
  return dt => {
    const x = G.driving ? G.pcar.x : P.x, z = G.driving ? G.pcar.z : P.z, rm = G.driving ? null : roomAt2(P.x, P.y, P.z), e = camera.matrixWorld.elements; listen(x, (G.driving ? .5 : P.y) + 1.4, z, Math.atan2(-e[8], -e[10]) + Math.PI, rm ? .35 : 0);
    // each foot is watched on its own: a step sounds at the moment the foot comes down
    if (!G.driving && !G.sitting && !me.air && !me.swim && !G.scoot) { const sp = P.v; for (const f of feet) { const y = f.b.matrixWorld.elements[13] - P.y; f.t += dt; f.lo = Math.min(f.lo + dt * .02, y); if (!f.up) { if (y > f.lo + .055) f.up = true; } else if (y < f.lo + .03) { f.up = false; if (sp > .35 && f.t > .16) { f.t = 0; const s = G.surface(), k = Math.min(1, sp / 4); if (s === 'water' && inPool(P.x, P.z) && POOL.y - P.y < .02) continue; sfx('step_' + s, { v: LOUD[s] * (.45 + .6 * k) * (.85 + R() * .3), rate: .94 + R() * .12 + k * .05, wet: s === 'marble' ? .28 : rm ? .1 : 0, pan: f === feet[0] ? -.08 : .08 }); } } } }
    const r0 = rm ? rm[0] : null, s0 = !G.driving && P.y < 2.6 ? G.shopAt?.(P.x, P.z) || null : null; if (!first && !G.driving) { if (!r0 !== !room && P.y > 3) sfx(r0 ? 'door_close' : 'door_open', { v: .4, wet: .2 }); if (s0 !== shop) { if (s0) sfx('shopbell', { v: .34 }); else sfx('door_close', { v: .2 }); } } room = r0; shop = s0; first = false;
    // birdsong from the trees by day; a dove now and then; further away and quieter indoors
    if ((bird -= dt) < 0) { bird = 2.5 + R() * 6; if (sky.night < .35 && sky.over < .6 && (x < 210 || z > 176)) { const a = R() * 6.28, d = 6 + R() * 14; sfx(R() < .8 ? 'songbird' : 'dove', { v: rm ? .12 : .34, rate: .9 + R() * .25, at: [x + Math.cos(a) * d, 6 + (rm ? 4 : 0), z + Math.sin(a) * d], far: 34 }); } }
  };
}
