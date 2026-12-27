// The sound of the undersea world. Every sound is made on the spot from simple waves; there are no recordings and nothing from any show.
import { wave, bed } from './audio.js';
const R = Math.random;
// one gliding tone. o: vib (wobble per second), depth, delay, at (a place: it gets quieter with distance)
export const glide = (a, b, len, v, type = 'sine', o = {}) => wave(a, b, len, v, type, o);
export const blub = (v = .05, at) => { const f = 190 + R() * 260; glide(f, f * (1.9 + R() * .8), .09 + R() * .06, v, 'sine', { at }); };
export const blubs = (n, v, at) => { for (let i = 0; i < n; i++) setTimeout(() => blub(v, at), i * (55 + R() * 50)); };
export const boing = () => { glide(170, 520, .34, .085, 'triangle', { vib: 17, depth: .1 }); glide(340, 1040, .3, .025, 'sine', { vib: 17, depth: .1 }); };
export const land = () => { glide(210, 80, .16, .09, 'sine'); blubs(2, .03); };
export const rise = () => glide(260 + R() * 60, 520 + R() * 90, .22, .03, 'sine', { vib: 9 });
export const whee = up => glide(up ? 380 : 1150, up ? 1250 : 330, .5, .04, 'sine', { vib: 7, depth: .02 });
export const zing = () => { for (let i = 0; i < 6; i++) glide(900 + i * 130, 1500 + R() * 700, .05, .035, 'square', { delay: i * .035 }); };
export const plinks = (l, v = .055, gap = .09) => l.forEach((f, i) => { glide(f, f, .3, v, 'triangle', { delay: i * gap }); glide(f * 3.98, f * 3.98, .09, v * .3, 'sine', { delay: i * gap }); });
// talking: a short run of nonsense syllables, each voice with its own height, speed and colour
const VOICE = { bob: [430, .075, 'triangle', .05, 1.5], star: [135, .15, 'triangle', .075, 1.15], boss: [170, .1, 'sawtooth', .04, 1.3], squid: [255, .12, 'square', .024, .8], folk: [300, .09, 'triangle', .045, 1.25] };
export function chat(kind, text, at) { const [f, len, type, v, up] = VOICE[kind] || VOICE.folk, n = Math.min(9, Math.max(2, Math.round(text.length / 6))), base = kind in VOICE ? f : f * (.75 + R() * .6); for (let i = 0; i < n; i++) { const a = base * (.86 + R() * .3); glide(a, a * (i === n - 1 && text.endsWith('?') ? 1.5 : 1 + (up - 1) * (R() - .25)), len * .95, v, type, { delay: i * len * 1.15, at }); } }
export const putter = (on, speed = 0, gas = 0, air = false) => bed('putter', on, speed, gas, air);
export const deep = (on, dry) => bed('deep', on, dry ? .35 : 1);
