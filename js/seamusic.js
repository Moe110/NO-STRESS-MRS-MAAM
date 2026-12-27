// The town band under the sea: a slow boardwalk waltz for squeezebox, plucked strings, bass and glasses. It comes out of a shell on the square,
// so it grows as she walks up to it. The tune was written for this game.
import { stage, stand } from './audio.js';

const hz = n => 440 * 2 ** ((n - 69) / 12), BPM = 126, B0 = 60 / BPM; let B = B0;
// 24 bars of three beats: chord roots with their notes, then the tune as [note, beats]
const CH = { F: [41, 57, 60, 65], C7: [36, 58, 60, 64], Bb: [34, 58, 62, 65], Gm: [43, 58, 62, 67], Dm: [38, 57, 62, 65], A7: [45, 57, 61, 67] }, SONG = 'F F C7 C7 Gm C7 F C7 F A7 Dm Bb F C7 F F Bb Bb F Dm Gm C7 F F'.split(' ');
const TUNE = [[69, 1.5], [72, .5], [69, 1], [65, 2], [0, 1], [67, 1.5], [70, .5], [67, 1], [64, 3], [62, 1], [67, 1], [70, 1], [69, 1], [67, 1], [64, 1], [65, 2], [69, 1], [67, 3], [69, 1.5], [72, .5], [77, 1], [76, 2], [73, 1], [74, 1.5], [72, .5], [69, 1], [70, 2], [74, 1], [72, 1], [69, 1], [65, 1], [67, 1.5], [69, .5], [67, 1], [65, 3], [0, 3], [74, 2], [77, 1], [74, 1], [70, 2], [72, 1.5], [74, .5], [72, 1], [69, 2], [65, 1], [70, 1], [69, 1], [67, 1], [64, 1.5], [67, .5], [72, 1], [65, 3], [0, 3]];
let timer = 0, next = 0, beat = 0, k = 0, wait = 0, S = null, on = false, duck = 1;
function note(f, t, len, v, type, cut, o = {}) { const a = S.ac, w = a.createOscillator(), g = a.createGain(), l = a.createBiquadFilter(); w.type = type; w.frequency.value = f; if (o.vib) { const m = a.createOscillator(), q = a.createGain(); m.frequency.value = 5.4; q.gain.value = f * .006; m.connect(q); q.connect(w.frequency); m.start(t + .12); m.stop(t + len + .05); } l.type = 'lowpass'; l.frequency.value = cut; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + (o.soft || .006)); if (o.hold) { g.gain.setValueAtTime(v, t + len * .75); g.gain.linearRampToValueAtTime(0, t + len); } else g.gain.exponentialRampToValueAtTime(.0006, t + len); w.connect(l); l.connect(g); g.connect(S.in); w.start(t); w.stop(t + len + .02); }
function shake(t, v) { const a = S.ac, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = S.nbuf; f.type = 'highpass'; f.frequency.value = 5200; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + .07); s.connect(f); f.connect(g); g.connect(S.in); s.start(t, Math.random()); s.stop(t + .08); }
function pump() {
  if (!on || S.ac.state !== 'running') return; if (next < S.ac.currentTime - .4) next = S.ac.currentTime + .08;
  while (next < S.ac.currentTime + .3) { const bar = Math.floor(beat / 3) % SONG.length, q = beat % 3, c = CH[SONG[bar]], sw = (Math.random() - .5) * .012; if (bar === 0 && q === 0) { k = 0; wait = 0; }
    if (q === 0) { note(hz(c[0]), next, B * 1.4, .17, 'triangle', 420); note(hz(c[0] - 12), next, B * 1.1, .1, 'sine', 300); } else { c.slice(1).forEach((n, i) => note(hz(n + 12), next + i * .014 + sw, .34, .034, 'triangle', 2600)); shake(next + sw, q === 1 ? .012 : .018); }
    if (q === 0) c.slice(1).forEach(n => note(hz(n), next, B * 2.7, .012, 'sawtooth', 900, { soft: .12, hold: 1 }));
    // the tune, first on the squeezebox, the second time round on water glasses
    const second = Math.floor(beat / (SONG.length * 3)) % 2; let at = wait; while (at < 1 - 1e-6 && k < TUNE.length) { const [n, l] = TUNE[k++], t = next + at * B; if (n) { if (second) { note(hz(n + 12), t, Math.min(1.5, l * B * 1.6), .05, 'sine', 6000); note(hz(n + 12) * 3.93, t, .12, .01, 'sine', 9000); } else { note(hz(n), t, l * B * .96, .03, 'sawtooth', 1700, { soft: .04, hold: 1, vib: l > 1 }); note(hz(n) * 1.004, t, l * B * .96, .022, 'square', 1300, { soft: .05, hold: 1 }); } } at += l; } wait = at - 1; beat++; next += B; }
}
export const band = { get on() { return on; },
  play(v, x, y, z, fast = 1) { if (v === on) return; if (v) { B = B0 / fast; S = stage(); if (!S) return; stand(x, y, z); beat = k = 0; wait = 0; next = S.ac.currentTime + .15; timer = setInterval(pump, 80); } else { clearInterval(timer); S?.in.gain.setTargetAtTime(0, S.ac.currentTime, .2); } on = v; },
  // quiet: something else is playing (a radio) or somebody talks
  update(quiet = 0) { if (!on) return; duck += ((1 - quiet) - duck) * .05; S.in.gain.setTargetAtTime(S.vol * 1.1 * duck, S.ac.currentTime, .25); } };
