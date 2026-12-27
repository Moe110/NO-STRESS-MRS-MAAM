// What the world sounds like around her: doors, shop bells, birdsong and the taps of the interface. Walking is silent.
import { camera } from './gfx.js';
import { sky } from './sky.js';
import { sfx, listen, preload, ui as click } from './audio.js';
import { F1, F2, roomAt2 } from './mansion.js';

const R = Math.random;
// carpets: middle, size and floor; their edges are what clumsy feet find
export const RUGS = [[-15, -9.8, 5.4, 4.2, F1], [14.1, .1, 7.7, 4.5, F1], [14, 1.2, 5, 4.2, F2], [11.4, -8.4, 1.8, .8, F2], [-14, 1.6, 4.6, 3, F2], [-9, -8.6, 3.4, 2.6, F2]];
export const rugAt = (x, z, y) => RUGS.findIndex(r => Math.abs(x - r[0]) < r[2] / 2 && Math.abs(z - r[1]) < r[3] / 2 && Math.abs(y - r[4]) < .6);
export function makeAmbience(G) {
  const { P } = G; let room = null, shop = null, bird = 3, first = true;
  setTimeout(preload, 1500);
  // every button answers with a soft tap; the stick, the pedals and the horn have their own feel
  document.addEventListener('click', e => { const b = e.target.closest?.('button,[data-a]'); if (b && !b.closest('#move,.pedals,#game canvas') && b.type !== 'range') click('tap'); }, true);
  return dt => {
    const x = G.driving ? G.pcar.x : P.x, z = G.driving ? G.pcar.z : P.z, rm = G.driving ? null : roomAt2(P.x, P.y, P.z), e = camera.matrixWorld.elements; listen(x, (G.driving ? .5 : P.y) + 1.4, z, Math.atan2(-e[8], -e[10]) + Math.PI, rm ? .35 : 0);
    const r0 = rm ? rm[0] : null, s0 = !G.driving && P.y < 2.6 ? G.shopAt?.(P.x, P.z) || null : null; if (!first && !G.driving) { if (!r0 !== !room && P.y > 3) sfx(r0 ? 'door_close' : 'door_open', { v: .4, wet: .2 }); if (s0 !== shop) { if (s0) sfx('shopbell', { v: .34 }); else sfx('door_close', { v: .2 }); } } room = r0; shop = s0; first = false;
    // birdsong from the trees by day; a dove now and then; further away and quieter indoors
    if ((bird -= dt) < 0) { bird = 2.5 + R() * 6; if (sky.night < .35 && sky.over < .6 && (x < 210 || z > 176)) { const a = R() * 6.28, d = 6 + R() * 14; sfx(R() < .8 ? 'songbird' : 'dove', { v: rm ? .12 : .34, rate: .9 + R() * .25, at: [x + Math.cos(a) * d, 6 + (rm ? 4 : 0), z + Math.sin(a) * d], far: 34 }); } }
  };
}
