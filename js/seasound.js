// The sound of the undersea world. Every sound is made on the spot from simple waves; there are no recordings and nothing from any show.
import { wave, bed, noise, record, playBuffer } from './audio.js';
import { mine } from './mysounds.js';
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
export function chat(kind, text, at, o = {}) { const [f, len, type, v, up] = VOICE[kind] || VOICE.folk, n = Math.min(9, Math.max(2, Math.round(text.length / 6))), base = kind in VOICE ? f : f * (.75 + R() * .6); for (let i = 0; i < n; i++) { const a = base * (.86 + R() * .3); glide(a, a * (i === n - 1 && text.endsWith('?') ? 1.5 : 1 + (up - 1) * (R() - .25)), len * .95, v, type, { delay: (o.delay || 0) + i * len * 1.15, at, voice: true }); } }
export const putter = (on, speed = 0, gas = 0, air = false) => bed('putter', on, speed, gas, air);
export const deep = (on, dry) => bed('deep', on, dry ? .35 : 1);

/* ---------- the soundboard: every sound of the sea by name. all of them are made here ---------- */
const G = (a, b, len, v, type, delay = 0, o = {}) => glide(a, b, len, v, type, { delay, ...o }), H = (len, v, a, b, delay = 0, at, q = .7) => { if (at) return; noise(len, v, a, b, q, delay); }, say = (k, t) => at => chat(k, t, at);
export const SOUNDS = {
  hello: ['SpongeBob says hi', 'message-circle', 'Voices', say('bob', 'hi, I am SpongeBob!')], who: ['SpongeBob introduces himself', 'user-round', 'Voices', say('bob', 'I am SpongeBob, and I am ready for anything today')], what: ['You what?', 'ear', 'Voices', at => { chat('bob', 'you what?', at); G(300, 900, .3, .05, 'triangle', .3, { at, vib: 12, voice: true }); }],
  giggle: ['A bubbly giggle', 'laugh', 'Voices', at => { for (let i = 0; i < 7; i++) G(520 + i % 2 * 130 - i * 14, 640 + i % 2 * 150 - i * 14, .07, .05, 'triangle', i * .105, { at, voice: true, vib: 20 }); blubs(5, .03, at); }],
  star: ['Patrick has a thought', 'star', 'Voices', say('star', 'I forgot what I was thinking')], patronage: ['Thank you for your patronage', 'hand-coins', 'Voices', at => { chat('boss', 'thank you for your patronage', at); [988, 1319, 1568].forEach((f, i) => G(f, f, .16, .035, 'triangle', .75 + i * .07, { at })); }],
  sigh: ['Squidward sighs', 'frown', 'Voices', at => { G(330, 150, .9, .035, 'square', 0, { at, vib: 5, depth: .02, voice: true }); chat('squid', 'wonderful', at, { delay: 1 }); }], choc: ['Somebody wants chocolate', 'candy', 'Voices', at => { for (let i = 0; i < 3; i++) G(420 + i * 90, 900 + i * 60, .26, .08, 'sawtooth', i * .2, { at, vib: 14, depth: .06, voice: true }); }],
  leg: ['My leg!', 'footprints', 'Oops', at => { G(900, 180, .42, .05, 'sine', 0, { at, vib: 6 }); G(110, 45, .16, .16, 'sine', .42, { at }); H(.16, .1, 700, 200, .42, at); G(380, 760, .16, .09, 'triangle', .62, { at, voice: true }); G(620, 300, .42, .09, 'triangle', .8, { at, vib: 9, depth: .07, voice: true }); }],
  womp: ['A sad tuba', 'megaphone', 'Oops', at => { [[147, 139], [131, 124], [110, 73]].forEach(([a, b], i) => { G(a, b, i > 1 ? .85 : .3, .075, 'sawtooth', i * .34, { at, vib: i > 1 ? 6 : 0, depth: .025 }); G(a * 2, b * 2, i > 1 ? .8 : .28, .03, 'triangle', i * .34, { at }); }); }],
  fail: ['Everything goes wrong', 'zap', 'Oops', at => { G(1300, 160, .7, .05, 'triangle', 0, { at, vib: 11, depth: .05 }); for (let i = 0; i < 8; i++) { const d = .7 + i * .075 + (i % 3) * .02; G(240 + (i * 97) % 500, 160, .08, .06, 'square', d, { at }); H(.09, .07, 2600 - i * 220, 500, d, at); } G(1760, 1740, .8, .03, 'sine', 1.42, { at, vib: 16, depth: .01 }); }],
  boing: ['Boing', 'chevrons-up', 'Oops', () => boing()], crash: ['A soft landing', 'arrow-down-to-line', 'Oops', () => land()],
  curtain: ['The bubble curtain', 'bubbles', 'Moments', () => { for (let i = 0; i < 26; i++) { const f = 220 + i * 22 + R() * 260; G(f, f * 2.1, .08 + R() * .05, .035 + R() * .02, 'sine', i * .045 + R() * .03); } H(1.3, .07, 260, 1500); G(196, 784, 1.1, .03, 'sine', .1, { vib: 6 }); }],
  later: ['Much, much later', 'clock', 'Moments', () => { G(98, 97, 2.2, .1, 'sine'); G(196.5, 195, 1.7, .05, 'triangle'); [392, 466, 587, 698, 932, 1175].forEach((f, i) => { G(f, f, .6, .035, 'triangle', .35 + i * .11); G(f * 3.98, f * 3.98, .1, .01, 'sine', .35 + i * .11); }); G(1400, 1397, 1, .02, 'sine', 1.1, { vib: 5 }); }],
  tada: ['Well done!', 'trophy', 'Moments', () => plinks([523, 659, 784, 1047, 784, 1047, 1319])], zing: ['Caught one', 'zap', 'Moments', () => zing()], order: ['Order up', 'utensils', 'Moments', at => { for (const d of [0, .16]) { G(2093, 2090, .5, .05, 'sine', d, { at }); G(5560, 5550, .2, .014, 'sine', d, { at }); } }],
  crab: ['Crab steps', 'shell', 'Steps', at => { for (let i = 0; i < 10; i++) step('boss', at, i * .11); }], squid: ['Squid steps', 'droplets', 'Steps', at => { for (let i = 0; i < 6; i++) step('squid', at, i * .24); }], sponge: ['Squeaky steps', 'footprints', 'Steps', at => { for (let i = 0; i < 6; i++) step('bob', at, i * .22); }], waddle: ['Starfish waddle', 'star', 'Steps', at => { for (let i = 0; i < 5; i++) step('star', at, i * .3); }],
};
// one foot on the ground: claws tick, tentacles pop, a wet shoe squeaks, a big belly thuds
export function step(kind, at, delay = 0) { const k = .9 + R() * .2; if (kind === 'boss') { G(1500 * k, 900 * k, .025, .045, 'square', delay, { at }); G(2300 * k, 1700 * k, .02, .025, 'square', delay + .035, { at }); } else if (kind === 'squid') { G(320 * k, 700 * k, .05, .05, 'sine', delay, { at }); G(180 * k, 90 * k, .07, .05, 'sine', delay + .04, { at }); } else if (kind === 'bob') { G(780 * k, 1080 * k, .05, .022, 'triangle', delay, { at }); G(190 * k, 110 * k, .05, .04, 'sine', delay, { at }); } else if (kind === 'star') { G(120 * k, 62 * k, .11, .085, 'sine', delay, { at }); } else G(210 * k, 120 * k, .045, .03, 'sine', delay, { at }); }

/* ---------- moments of the game that have a sound. she can put a sound of her own on each of them ---------- */
export const MOMENTS = { enter: ['Diving in and going through doors', 'curtain'], card: ['The "much later" cards', 'later'], bob: ['Talking to SpongeBob', 'hello'], star: ['Talking to Patrick', 'star'], boss: ['Talking to Mr. Krabs', 'patronage'], squid: ['Talking to Squidward', 'sigh'], leg: ['Somebody trips', 'leg'], womp: ['A small mishap', 'womp'], fail: ['A big fail', 'fail'], win: ['A finished quest', 'tada'] };
// returns true when her own sound was used, so that the usual one stays quiet
export const own = (id, o) => { const b = mine.buffer(mine.when[id]); return !!(b && playBuffer(b, o)); };
export function moment(id, at) { if (own(id, { at })) return; SOUNDS[MOMENTS[id][1]][3](at); }
let stop = null; export const hushBoard = () => { stop?.(); stop = null; };
export function board(id) { hushBoard(); const s = SOUNDS[id]; if (s) stop = record(() => s[3]()); else { const b = mine.buffer(id); if (b) stop = playBuffer(b, { v: 1 }); else mine.ready(id).then(q => { if (q) stop = playBuffer(q, { v: 1 }); }); } }
