// BikiniBottomAudioManager: one place that knows every sound of the undersea world. Each moment of the game has a name, the file names that belong to it
// and a sound made in the game (seasound.js) that plays when there is no such file. The files themselves are hers and are not part of this game:
// on her own computer serve.py reads them from her sounds folder, anywhere else she adds them in the phone and they stay in that browser.
import { ctx, playBuffer } from './audio.js';
import { save } from './save.js';
import { mine } from './mysounds.js';
import { SOUNDS, glide, step as stepSound, chat, blubs } from './seasound.js';

const G = (a, b, len, v, type, delay = 0, at, o = {}) => glide(a, b, len, v, type, { delay, at, ...o }), org = k => at => SOUNDS[k][3](at);
/* ---------- a few more sounds that are made here ---------- */
const MADE = {
  horn: at => { for (const [f, v, t] of [[87, .16, 'sawtooth'], [88.4, .12, 'sawtooth'], [174, .06, 'triangle'], [261, .03, 'triangle']]) G(f, f * .97, 1.7, v, t, 0, at, { vib: 3, depth: .006 }); blubs(6, .04, at); },
  purr: at => { for (let i = 0; i < 16; i++) G(58 + i % 2 * 9, 50, .07, .1, 'triangle', i * .078, at); G(620, 420, .3, .035, 'triangle', 1.35, at, { vib: 8, depth: .04 }); },
  coins: at => { [988, 1319, 1568, 1976, 1319, 1760, 2349].forEach((f, i) => G(f, f, .14, .04, 'triangle', i * .07, at)); chat('boss', 'a paying customer', at, { delay: .5 }); },
  drama: at => { for (const f of [73, 110, 147, 208]) G(f, f * .985, 1.4, .075, 'sawtooth', 0, at, { vib: 5, depth: .01 }); G(55, 40, .5, .2, 'sine', 0, at); }, drama3: at => { [0, .24, .48].forEach((d, i) => { for (const f of [82, 123, 175]) G(f * (1 + i * .06), f * (1 + i * .06), i > 1 ? 1.3 : .2, .075, 'sawtooth', d, at, { vib: 6, depth: i > 1 ? .012 : 0 }); G(60, 42, .22, .18, 'sine', d, at); }); },
  tut: at => chat('squid', 'oh well, how lovely', at), laugh: org('giggle'), eek: at => { for (let i = 0; i < 4; i++) G(720 + i * 90, 1250 + i * 60, .17, .05, 'triangle', i * .15, at, { vib: 18, depth: .07, voice: true }); }, brr: at => { for (let i = 0; i < 12; i++) G(410 + i % 2 * 60, 380, .045, .045, 'square', i * .058, at, { voice: true }); },
  stink: at => { for (let i = 0; i < 5; i++) G(150 - i * 12, 95, .16, .06, 'sawtooth', i * .13, at, { vib: 13, depth: .1 }); blubs(4, .05, at); }, yuck: at => { G(260, 130, .5, .07, 'sawtooth', 0, at, { vib: 11, depth: .09, voice: true }); }, bleep: at => { G(2100, 3400, .09, .05, 'sine', 0, at); G(3300, 1900, .12, .05, 'sine', .1, at); G(2400, 3600, .1, .04, 'sine', .24, at); },
  steps: k => at => { for (let i = 0; i < 6; i++) stepSound(k, at, i * .2); }, bells: at => [523, 659, 784].forEach((f, i) => G(f, f, .5, .04, 'triangle', i * .14, at)), none: () => {} };

/* ---------- the moments. n: name on her phone, f: file names that belong here (any of them), d: what plays without a file, gap: seconds before it may play again, v: loudness, talk: moves somebody's lips ---------- */
export const CUES = {
  enter: { n: 'Diving in and going through doors', f: ['spongebob-bubble', 'bubble-transition'], d: org('curtain'), gap: .6 }, music: { n: 'Music in town', f: ['hawaiian-cocktail'], d: MADE.none, loop: 1, v: .5 }, rush: { n: 'Music for the lunch rush', f: ['spongebob-music'], d: MADE.none, loop: 1, v: .5 },
  bob: { n: 'SpongeBob says hello', f: ['hi-im-spongebob'], d: org('hello'), talk: 1, gap: 4 }, bob2: { n: 'SpongeBob introduces himself', f: ['im-spongebob'], d: org('who'), talk: 1, gap: 4 }, what: { n: 'SpongeBob is surprised', f: ['you-what-spongebob', 'you-what'], d: org('what'), talk: 1, gap: 3 }, laugh: { n: 'SpongeBob laughs', f: ['spongebob-laughing'], d: MADE.laugh, talk: 1, gap: 2 }, scream: { n: 'SpongeBob screams', f: ['spongebob-screaming'], d: MADE.eek, talk: 1, gap: 4 }, shiver: { n: 'SpongeBob shivers', f: ['spongebob-shiver'], d: MADE.brr, gap: 3 },
  star: { n: 'Talking to Patrick', f: [], d: org('star'), talk: 1, gap: 3 }, boss: { n: 'Mr. Krabs greets a customer', f: ['mr-krabs-money', 'hello-i-like-money', 'i-like-money'], d: MADE.coins, talk: 1, gap: 5 }, thanks: { n: 'A guest pays', f: ['thank-you-for-your-patronage'], d: org('patronage'), talk: 1, gap: 4 }, squid: { n: 'Talking to Squidward', f: [], d: org('sigh'), talk: 1, gap: 4 }, tut: { n: 'Somebody complains', f: ['oh-brother-this-guy'], d: MADE.tut, talk: 1, gap: 4 },
  horn: { n: 'The foghorn alarm clock', f: ['spongebob-fog-horn', 'fog-horn'], d: MADE.horn, gap: 2 }, meow: { n: 'The snail', f: ['gary_meow', 'gary-meow', 'meow'], d: MADE.purr, gap: 1.5 }, nose: { n: 'A funny little tune', f: ['nose-flute'], d: MADE.bells, gap: 3 },
  hit2: { n: 'A rush order', f: ['dramatic-impact-2'], d: MADE.drama, gap: 3 }, hit3: { n: 'A very serious order', f: ['dramatic-impact-3'], d: MADE.drama3, gap: 3 }, leg: { n: 'Somebody trips', f: ['my-leg_2', 'my-leg'], d: org('leg'), gap: 2 }, womp: { n: 'A small mishap', f: ['bo-womp'], d: org('womp'), gap: 1.5 }, fail: { n: 'A big fail', f: ['spongebob-fail'], d: org('fail'), gap: 3 }, win: { n: 'A finished quest', f: [], d: org('tada'), gap: 1 },
  stink: { n: 'Next to the slop', f: ['sponge-stank-noise', 'stank'], d: MADE.stink, gap: 9 }, yuck: { n: 'Tasting the slop', f: ['sponge-bob-disgusting', 'disgusting'], d: MADE.yuck, talk: 1, gap: 3 }, bleep: { n: 'A word nobody may hear', f: ['spongebob-dolphin', 'dolphin'], d: MADE.bleep, gap: .5 },
  walkBoss: { n: 'Crab steps', f: ['cartoon-mr-krab-walking', 'krab-walking'], d: MADE.steps('boss'), v: .35, walk: 1 }, walkSquid: { n: 'Squid steps', f: ['squidward-walk-effect', 'squidward-walk'], d: MADE.steps('squid'), v: .35, walk: 1 }, walkBob: { n: 'Squeaky steps', f: ['spongebob-walk'], d: MADE.steps('bob'), v: .3, walk: 1 },
  card: { n: 'Time card: later', f: ['img_0496', 'a-few-moments-later'], d: org('later'), gap: 1 }, card5: { n: 'Time card: five minutes', f: ['5-minutes-later-spongebob', '5-minutes-later'], d: org('later'), gap: 1 }, card60: { n: 'Time card: one hour', f: ['one-hour-later'], d: org('later'), gap: 1 }, card120: { n: 'Time card: two hours', f: ['spongebob-two-hours-later', 'two-hours-later'], d: org('later'), gap: 1 }, card2000: { n: 'Time card: two thousand years', f: ['spongebob-2000-years-later', '2000-years-later'], d: org('later'), gap: 1 },
};
const key = s => s.toLowerCase().replace(/\.[a-z0-9]{2,4}$/, '').replace(/\(\d+\)|[^a-z0-9]+/g, ' ').trim().replace(/ /g, '-');
// exact names first; a longer name that contains one of ours counts too ("tiktok-one-hour-later-hd.mp3"), the longest match wins
const NAMES = Object.entries(CUES).flatMap(([id, c]) => c.f.map(f => [key(f), id])).sort((a, b) => b[0].length - a[0].length); export const cueOf = name => { const k = key(name); return (NAMES.find(q => q[0] === k) || NAMES.find(q => q[0].length > 5 && k.includes(q[0])))?.[1] || ''; };

const last = {}, live = new Set(); let talkT = 0, loops = {}, auto = {}, seen = -1;
const match = () => { if (seen === mine.rev) return auto; seen = mine.rev; auto = {}; for (const s of mine.list) { const id = cueOf(s.file || s.name); if (id && !auto[id]) auto[id] = s.id; } return auto; };
export const BikiniBottomAudioManager = {
  cues: CUES, get auto() { return match(); },
  // which of her files belongs to this moment: the one she chose, else the one with the right name. '-' means she wants the game's own sound
  file(id) { const w = save.snd[id]; return w === '-' ? '' : w || match()[id] || ''; },
  has(id) { return !!this.file(id); },
  // the first touch starts the sound on phones and unpacks the short files, so that they play without a delay. long music is unpacked when it is wanted
  unlock() { ctx()?.resume?.().catch?.(() => {}); this.preload(); }, preload() { for (const id in CUES) { const f = this.file(id), s = f && mine.list.find(q => q.id === f); if (s && (s.size || 0) < 7e5) mine.ready(f); } },
  // at: a place in the world. at most six files at once, one voice at a time, and every moment waits a little before it repeats
  play(id, at, o = {}) { const c = CUES[id], a = ctx(), t = performance.now() / 1000; if (!c || !a) return false; if (t - (last[id] ?? -99) < (o.gap ?? c.gap ?? 0)) return true; const b = mine.buffer(this.file(id)); if (this.file(id) && !b) mine.ready(this.file(id)); last[id] = t;
    if (b) { if (live.size >= 6 || c.talk && t < talkT) return true; const stop = playBuffer(b, { v: (o.v ?? 1) * (c.v ?? 1), at, voice: !!c.talk, space: true, done: () => live.delete(stop) }); if (!stop) return true; live.add(stop); if (c.talk) talkT = t + Math.min(b.duration, 4); return b.duration; } if (o.only) return false; c.d(at); return true; },
  // music that goes on until it is told to stop. returns false when she has no file for it, then the game's own band plays
  loop(id, on, v = 1) { const l = loops[id]; if (!on) { delete loops[id]; l?.stop?.(); return true; } if (l) return true; const f = this.file(id); if (!f) return false; const me = loops[id] = {}; mine.ready(f).then(b => { if (loops[id] !== me) return; if (!b) { delete loops[id]; return; } me.stop = playBuffer(b, { v: v * CUES[id].v, loop: true, music: true }); }); return true; },
  // soft steps while somebody walks close by: her file runs once from start to end, then again if they are still walking
  walk(kind, at, d) { const id = { boss: 'walkBoss', squid: 'walkSquid', bob: 'walkBob' }[kind]; if (!id || !this.has(id)) return stepSound(kind, at); const b = mine.buffer(this.file(id)); this.play(id, at, { gap: b ? b.duration + .1 : 1, v: Math.max(.2, 1 - d / 14) }); },
  stopAll() { for (const s of [...live]) s(); live.clear(); for (const k in loops) this.loop(k, false); talkT = 0; },
};
export const cue = (id, at, o) => BikiniBottomAudioManager.play(id, at, o), moment = cue;
