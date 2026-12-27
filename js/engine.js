// The engines of her eight cars: cylinders, firing order, exhaust, turbo and redline of the real ones, and a gearbox that turns road speed into revs.
// The sound itself is made in engine-worklet.js on the audio thread. When a browser has no worklets the two recorded loops in audio.js are used instead.
const V12 = [1, 12, 5, 8, 3, 10, 6, 7, 2, 11, 4, 9], even = (order, right, off = 0) => { const n = order.length, seen = [0, 0]; return order.map((c, i) => { const b = right(c) ? 1 : 0; return [b, (i + (b ? off : 0)) / n % 1, 1 + ((c * 7 % 5) - 2) * .018 + 0 * seen[b]++]; }); };
// order: cylinders in the order they fire, bank: which of them share an exhaust pipe. head, box, tail: pipe lengths in metres. open: how far the exhaust lets the treble through (Hz, closed and open)
// gears: number of gears, swift: length of a gear change (s), pops: crackle when she lifts off, vol: how loud beside the others
const BASE = { heat: 1.7, back: .5, damp: .42, hard: .7, rise: 34, fall: 5.6, vary: .05, jit: .004, gas: .035, rasp: .16, air: .5, howl: 120, turbo: 0, whine: 0, tick: 0, flutter: 0, pops: .3, vol: 1, swift: .1, launch: .34, inertia: 1 };
export const ENGINES = {
  // 3.0 flat six, two turbos, 7,500 rpm, eight-speed double clutch
  porsche: { ...BASE, name: 'Flat six, twin turbo', order: [1, 6, 2, 4, 3, 5], bank: c => c > 3, idle: 780, red: 7500, gears: 8, head: [.82, .9], box: [.27, .19], tail: 1.05, open: [900, 5200], rise: 44, fall: 7, hard: .74, turbo: .75, howl: 138, air: .6, pops: .55, rasp: .2, vary: .055 },
  // 6.3 V12 at 65 degrees with an electric motor beside it, 9,250 rpm
  laferrari: { ...BASE, name: 'V12, hybrid', order: V12, bank: c => c > 6, off: -.083, idle: 950, red: 9250, gears: 7, head: [.62, .66], box: [.18, .13], tail: .62, open: [1500, 8800], rise: 52, fall: 7.6, hard: .85, air: .95, howl: 188, rasp: .32, whine: .5, pops: .75, swift: .06, heat: 1.85, back: .44, damp: .55, vary: .035, inertia: .7, vol: 1.06 },
  // the same family of V12 in a grand tourer, quieter exhaust, 8,250 rpm
  gtc4: { ...BASE, name: 'V12', order: V12, bank: c => c > 6, off: -.083, idle: 850, red: 8250, gears: 7, head: [.72, .77], box: [.24, .17], tail: .95, open: [950, 6400], rise: 46, fall: 7, hard: .76, air: .8, howl: 158, rasp: .22, pops: .45, swift: .08, heat: 1.8, vary: .035, inertia: .85 },
  // 6.5 V12 at 60 degrees, 8,500 rpm, one clutch that bangs its gears in
  aventador: { ...BASE, name: 'V12', order: [1, 12, 4, 9, 2, 11, 6, 7, 3, 10, 5, 8], bank: c => c > 6, idle: 900, red: 8500, gears: 7, head: [.74, .86], box: [.2, .15], tail: .7, open: [1400, 8200], rise: 46, fall: 6.4, hard: .86, air: .85, howl: 150, rasp: .34, gas: .05, pops: 1, swift: .17, heat: 1.85, vary: .045, inertia: .85, vol: 1.08 },
  // 5.0 V8 with a flat crankshaft, two big turbos, 8,500 rpm, nine speeds that change at once
  jesko: { ...BASE, name: 'Flat-plane V8, twin turbo', order: [1, 5, 3, 7, 4, 8, 2, 6], bank: c => c > 4, idle: 850, red: 8500, gears: 9, head: [.66, .7], box: [.19, .14], tail: .68, open: [1250, 7600], rise: 50, fall: 6.6, hard: .9, turbo: 1.1, howl: 132, air: .55, rasp: .32, gas: .05, pops: .85, swift: .035, heat: 1.7, vary: .06, inertia: .55, flutter: 1, vol: 1.05 },
  // 4.0 V8 with a cross-plane crankshaft tuned to 700 hp: each side fires unevenly, that is the burble
  g63: { ...BASE, name: 'Cross-plane V8, twin turbo', order: [1, 5, 4, 2, 6, 3, 7, 8], bank: c => c > 4, idle: 680, red: 6800, gears: 9, head: [1.25, 1.4], box: [.38, .27], tail: 1.35, open: [700, 4800], rise: 27, fall: 4.5, hard: .72, turbo: .8, howl: 76, air: .4, rasp: .2, gas: .045, pops: 1, swift: .13, heat: 1.5, back: .58, vary: .075, jit: .007, inertia: 1.25, flutter: 1, vol: 1.1 },
  // 6.0 V12 with two turbos, wrapped in as much silence as possible
  maybach: { ...BASE, name: 'V12, twin turbo', order: V12, bank: c => c > 6, idle: 560, red: 6000, gears: 9, head: [1.05, 1.1], box: [.44, .33], tail: 1.7, open: [380, 1900], rise: 24, fall: 4.8, hard: .45, turbo: .3, howl: 70, air: .3, rasp: .04, gas: .015, pops: 0, swift: .24, heat: 1.45, vary: .025, jit: .002, inertia: 1.3, vol: .72 },
  // 1.5 four in a row, no turbo, four-speed automatic, honest and busy
  avanza: { ...BASE, name: 'Four in a row', order: [1, 3, 4, 2], bank: () => 0, idle: 760, red: 6300, gears: 4, head: [1.3, 1.3], box: [.3, .2], tail: 1.15, open: [800, 4200], rise: 42, fall: 6.2, hard: .62, howl: 124, air: .55, rasp: .3, tick: 1, pops: 0, swift: .3, heat: 1.6, vary: .06, jit: .005, inertia: .8, vol: .86, launch: .42 },
};
// loudness of each one measured at the same pedal and share of the redline, so that vol alone decides who is louder
export const LEVEL = { porsche: 1.34, laferrari: 0.91, gtc4: 1.14, aventador: 0.89, jesko: 0.84, g63: 1.36, maybach: 2.4, avanza: 0.98 };
export const plan = id => { const e = ENGINES[id] || ENGINES.porsche, { order, bank, off, ...o } = e; return { ...o, bank: undefined, fire: even(order, bank, off).sort((a, b) => a[1] - b[1]), level: LEVEL[id] || 1 }; };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// revs, pedal and turbo from how the car moves. no sound in here, so it can be tested by itself
export function makeRevs(id) {
  const e = ENGINES[id] || ENGINES.porsche, s = { rpm: 0, load: 0, spool: 0, gear: 1, cut: 0, crank: 1, age: 0, pop: 0, blow: 0, e }; let hold = 0, thWas = 0, lim = 0, lift = 0, was = 0;
  s.update = (dt, { v, throttle: th, top = 36, air = 0, back }) => {
    s.pop = s.blow = 0; s.age += dt; v = Math.abs(v); hold -= dt; s.cut -= dt; lim -= dt; if (s.age < .62) { s.crank = 1; s.rpm += (235 - s.rpm) * Math.min(1, dt * 14); s.load = .12; return s; } if (s.crank) { s.crank = 0; s.rpm = 420; }
    // gears are spread evenly in ratio from first to last, the last one never reaches the redline
    const n = e.gears, first = top * (n > 6 ? .2 : .27), last = top * 1.22, at = g => first * (last / first) ** ((g - 1) / (n - 1)), revs = g => v / at(g) * e.red;
    if (!s.gear || back) s.gear = 1; else if (hold < 0) { const up = e.red * (.36 + .6 * th), dn = e.red * (.2 + .34 * th * th); if (revs(s.gear) > up && s.gear < n) { s.gear++; s.cut = e.swift; hold = .28 + e.swift; if (th > .8 && e.pops > .4) s.pop = .5 * e.pops; } else if (s.gear > 1 && revs(s.gear) < dn && revs(s.gear - 1) < up * .93) { s.gear--; hold = .3; lift = .12; } }
    const flare = s.age < 1.5 ? e.idle * .9 * Math.exp(-(s.age - .62) * 3.4) : 0, slip = e.idle + th * (e.red * e.launch - e.idle) * clamp(1 - v / (at(1) * .5), 0, 1); let want = Math.max(slip, revs(s.gear), e.idle + flare); if (air > .15 && th > .3) want = e.red; if (want >= e.red * .995 && th > .5 && lim < -.05) lim = .045;
    const k = want > s.rpm ? 8 / e.inertia : 6.5 / e.inertia; s.rpm += (Math.min(want, e.red) - s.rpm) * (1 - Math.exp(-dt * (s.cut > 0 ? 22 : k))); s.rpm += Math.sin(s.age * 7.3) * (th < .05 && v < 1 ? 6 : 0) * dt; lift -= dt;
    const idle = th < .04 && v < 1.5 ? .16 : .02, lo = s.cut > 0 || lim > 0 ? .06 : Math.max(idle, th * (.62 + .38 * clamp(v / 8, 0, 1)), flare ? .35 : 0, lift > 0 ? .4 : 0); s.load += (lo - s.load) * (1 - Math.exp(-dt * (lo < s.load ? 26 : 14)));
    const sp = e.turbo ? clamp((s.rpm / e.red - .22) * 2.1, 0, 1) * th : 0; s.spool += (sp - s.spool) * (1 - Math.exp(-dt * (sp > s.spool ? 2.6 : 3.4))); const drop = th - thWas; thWas += clamp(th - thWas, -dt * 5, dt * 60); if (drop < -.45 && was >= 0) { was = -.6; if (s.spool > .4) s.blow = s.spool; } was += dt;
    if (!s.pop && e.pops && th < .06 && s.rpm > e.red * .42 && v > 4 && Math.random() < dt * 9 * e.pops * (s.rpm / e.red)) s.pop = (.25 + Math.random() * .5) * e.pops; return s; }; return s;
}

let mod = null, live = null; const MOD = new URL('./engine-worklet.js', import.meta.url).href;
export const canSynth = ac => !!(ac?.audioWorklet && window.AudioWorkletNode), warmEngine = ac => (canSynth(ac) ? mod ??= ac.audioWorklet.addModule(MOD).then(() => true, e => { console.warn('engine sound', e); return false; }) : Promise.resolve(false));
export const engineNow = () => live;
// every frame while she drives. returns false as long as the made engine is not there yet
export function runEngine(ac, dest, id, dt, c, inside) {
  if (live && (live.id !== id || live.ac !== ac)) endEngine(); if (!live) { warmEngine(ac).then(v => { if (live && live.ac === ac) live.ok = v; }); live = { id, ac, ok: undefined, revs: makeRevs(id), t: ac.currentTime }; } const l = live; if (!l.ok) return l.ok === undefined; // undefined: a moment of quiet while it loads
  if (!l.node) { try { l.node = new AudioWorkletNode(ac, 'nsmm-engine', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { ...plan(id), seed: 1 + Math.random() * 1e6 | 0 } }); } catch (e) { console.warn('engine sound', e); l.ok = false; return false; } l.cab = ac.createBiquadFilter(); l.cab.type = 'lowpass'; l.cab.Q.value = .4; l.cab.frequency.value = inside ? 900 : 16000; l.out = ac.createGain(); l.out.gain.value = 1; l.node.connect(l.cab); l.cab.connect(l.out); l.out.connect(dest); l.p = Object.fromEntries(['rpm', 'load', 'spool', 'road', 'crank', 'gain'].map(k => [k, l.node.parameters.get(k)])); l.p.gain.value = 0; l.p.rpm.value = 200; l.node.onprocessorerror = () => { l.ok = false; drop(l); }; l.revs = makeRevs(id); }
  const s = l.revs.update(dt, c), t = ac.currentTime, set = (p, v, k) => p.setTargetAtTime(v, t, k); set(l.p.rpm, s.rpm, .018); set(l.p.load, s.load, .015); set(l.p.spool, s.spool, .04); set(l.p.road, clamp(Math.abs(c.v) / 45, 0, 1), .06); set(l.p.crank, s.crank, .02); set(l.p.gain, s.e.vol * .5, .04); set(l.cab.frequency, inside ? 1100 + 1500 * s.load : 16000, .12); set(l.out.gain, inside ? .8 : 1, .12);
  if (s.pop) { l.node.port.postMessage({ pop: s.pop }); if (Math.random() < .5) l.node.port.postMessage({ pop: s.pop * .6, wait: .05 + Math.random() * .07 }); } if (s.blow) l.node.port.postMessage({ blow: s.blow }); return true;
}
const drop = l => { if (!l.node) return; try { l.node.port.postMessage('stop'); } catch { /* gone */ } for (const n of [l.node, l.cab, l.out]) n.disconnect(); l.node.port.close?.(); l.node = null; };
// ignition off: the revs fall, the sound fades, then every node is taken away
export function endEngine() { const l = live; live = null; if (!l?.node) return; const t = l.ac.currentTime; for (const [k, v, s] of [['rpm', 120, .22], ['load', 0, .04], ['spool', 0, .1], ['gain', 0, .14]]) { l.p[k].cancelScheduledValues(t); l.p[k].setTargetAtTime(v, t, s); } l.out.gain.setTargetAtTime(0, t + .25, .1); setTimeout(() => drop(l), 950); }
