// One whole engine on the audio thread: every cylinder fires at its own crank angle, the pulses run through two exhaust pipes, a collector and a muffler,
// with intake, turbo, starter and exhaust pops around it. Nothing is recorded.
//
// The combustion part (one pressure pulse per firing, varied from cycle to cycle, sent out as its gradient) is adapted from "Engine Sim" by
// Yigit Salih Emecen, https://github.com/YigitSalihEmecen/Engine_Sim, MIT licence:
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to
//   deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
//   sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright
//   notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT
//   WARRANTY OF ANY KIND, EXPRESS OR IMPLIED. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY.
// Changed here: decays are multiplied up step by step instead of calling exp for each sample, and pipes, muffler, turbo and pops live in the same loop,
// so that one car costs a phone about as much as a few oscillators.
const TAU = 6.283185307, MASK = 4095;
class Pipe { // sound runs to the open end and comes back upside down, duller each time
  constructor(len, back, damp) { this.b = new Float32Array(4096); this.i = 0; this.d = Math.max(4, Math.min(4000, len)); this.r = back; this.k = damp; this.l = 0; }
  run(x) { const j = this.i - this.d, a = Math.floor(j), f = j - a, b = this.b, y = b[a & MASK] * (1 - f) + b[a + 1 & MASK] * f; this.l += this.k * (y - this.l); const o = x - this.r * this.l; b[this.i & MASK] = o; this.i++; return o; }
}
class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() { const p = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: 'k-rate' }); return [p('rpm', 0, 0, 12000), p('load', 0, 0, 1), p('spool', 0, 0, 1), p('road', 0, 0, 1), p('crank', 0, 0, 1), p('gain', 0, 0, 2)]; }
  constructor({ processorOptions: o }) {
    super(); this.o = o; const sr = sampleRate; this.ev = o.fire.map(([bank, at, trim]) => ({ bank, at, trim, n: 0, next: at })); this.two = o.fire.some(f => f[0]); this.abs = 0; this.v = 0; this.live = []; this.pool = []; this.was = [0, 0]; this.lp = [0, 0]; this.seed = o.seed || 77; this.alive = true;
    const c = 343 * Math.sqrt(o.heat); this.head = o.head.map(l => new Pipe(2 * l / c * sr, o.back, o.damp)); this.box = [new Pipe(2 * o.box[0] / c * sr, .42, .5), new Pipe(2 * o.box[1] / c * sr, .34, .42)]; this.tail = new Pipe(2 * o.tail / c * sr, .3, .6);
    this.m1 = [0, 0]; this.m2 = [0, 0]; this.dc = [0, 0]; this.di = [0, 0]; this.ia = this.ib = 0; this.pn = 0; this.ph = [0, 0, 0, 0]; this.hs = 0; this.pops = []; this.blow = 0; this.bt = 0; this.wob = 0; this.n1 = 0; this.n2 = 0; this.ti = 0; this.lvl = 0; this.fired = 0;
    this.port.onmessage = ({ data: d }) => { if (d === 'stop') this.alive = false; else if (d.pop) this.pops.length < 6 && this.pops.push({ a: d.pop, e: 1, w: -(d.wait || 0) * sr, b: this.two && this.rnd() < .5 ? 1 : 0, l: 0 }); else if (d.blow) { this.blow = d.blow; this.bt = 0; } };
  }
  rnd() { let s = this.seed; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.seed = s; return (s >>> 0) / 4294967296; }
  process(_, [out], P) {
    const L = out[0], Rr = out[1] || L, n = L.length, o = this.o, sr = sampleRate, rpm = P.rpm[0], load = P.load[0], spool = P.spool[0], road = P.road[0], crank = P.crank[0], gain = P.gain[0], f0 = rpm / 120, dph = f0 / sr, rn = Math.min(1, rpm / o.red), low = Math.max(0, 1 - rpm / (o.idle * 2.4));
    if (!this.alive) return false; if (gain < 1e-4 && this.lvl < 1e-5) { L.fill(0); Rr.fill(0); return true; }
    const hard = o.hard * load, A = o.rise * (.55 + .85 * hard), B = o.fall * (1.25 - .35 * hard), cov = o.vary * (.7 + 2.3 * (1 - load) * (1 - load)) * (1 + low), rip = .0042 * low * (4 / Math.sqrt(this.ev.length)), kA = Math.exp(-A * dph), kB = Math.exp(-B * dph), knee = 1 - Math.exp(-TAU * Math.min(.42 * sr, 52 * f0 + 260) / sr);
    // the muffler opens up with load and revs; cars with a loud exhaust open further
    const cut = 1 - Math.exp(-TAU * Math.min(.4 * sr, (o.open[0] + (o.open[1] - o.open[0]) * (load * .62 + rn * .38)) * 1) / sr), amp = (.36 + .64 * load) * (.62 + .38 * rn) * o.level, air = o.air * load * (.3 + .7 * rn) * o.level, iw = TAU * o.howl * (1 + .35 * rn) / sr, tf = TAU * (1500 + 7600 * spool) / sr, wh = o.turbo * spool * spool * (.35 + .65 * load) * .012, hiss = o.turbo * spool * (.3 + .7 * load) * .02, el = o.whine * road * (.35 + .65 * load) * .02, ef = TAU * (180 + 5200 * road) / sr, tick = o.tick * .03 * (.5 + .5 * rn);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      // the crank does not turn evenly: each firing pushes it, compression holds it back
      const st = dph * (1 + this.v); this.v -= (rip * this.ev.length + 6 * this.v) * dph; this.abs += st;
      for (const e of this.ev) if (this.abs >= e.next) { e.n++; const g = (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73; e.next = e.n + e.at + (this.rnd() - .5) * o.jit * (1.6 - load) * (1 + low); if (e.next < this.abs) { e.n = Math.floor(this.abs) + 1; e.next = e.n + e.at; } const p = this.pool.pop() || {}; p.b = e.bank; p.a = Math.max(.15, 1 + g * cov) * (1 + (e.trim - 1) * (1 + 1.5 * low)); p.x = 1; p.y = 1; p.s = 0; this.live.push(p); this.v += rip * p.a; this.fired = 1; }
      let p0 = 0, p1 = 0; for (let j = this.live.length; j--;) { const p = this.live[j]; if (p.y < .002) { this.live[j] = this.live[this.live.length - 1]; this.live.pop(); this.pool.push(p); continue; } let v = p.a * (1 - p.x) * p.y; if (p.s < 5) v *= [.12, .4, .7, .9, .98][p.s]; p.s++; p.x *= kA; p.y *= kB; p.b ? p1 += v : p0 += v; }
      const w = this.rnd() * 2 - 1, inv = dph > 1e-9 ? .034 / dph : 0; this.n1 += .25 * (w - this.n1);
      let a = (p0 - this.was[0]) * inv, b = (p1 - this.was[1]) * inv; this.was[0] = p0; this.was[1] = p1; this.lp[0] += knee * (a - this.lp[0]); this.lp[1] += knee * (b - this.lp[1]); // gas rushing out sounds rough, most of all right at the start of each pulse
      a = this.lp[0] + w * p0 * o.gas * (.25 + load); b = this.lp[1] + w * p1 * o.gas * (.25 + load); a *= amp; b *= amp;
      for (let j = this.pops.length; j--;) { const q = this.pops[j]; if (q.w++ < 0) continue; q.l += .32 * (w - q.l); const v = q.a * q.e * (q.l * 1.9 + Math.sin(q.w * TAU * 92 / sr) * .5); q.e *= 1 - 1 / (.011 * sr); q.b ? b += v : a += v; if (q.e < .003) this.pops.splice(j, 1); }
      a = this.head[0].run(a); if (this.two) b = this.head[1].run(b); const mid = this.tail.run(this.two ? (a + b) * .5 : a);
      let l = this.two ? a * .55 + mid * .6 : mid, r = this.two ? b * .55 + mid * .6 : mid; l = this.box[0].run(l * .62); r = this.box[1].run(r * .62);
      // intake: the air box hums at its own note, pushed by the same pulses
      this.ia += iw * this.ib; this.ib += -iw * this.ia - this.ib * iw / 3.2 + ((p0 + p1) - this.pn) * air * .5 + w * air * .003; this.pn = p0 + p1; const inl = this.ia;
      this.m1[0] += cut * (l - this.m1[0]); this.m2[0] += cut * (this.m1[0] - this.m2[0]); this.m1[1] += cut * (r - this.m1[1]); this.m2[1] += cut * (this.m1[1] - this.m2[1]); const k = o.rasp; l = this.m2[0] + this.m1[0] * k + inl; r = this.m2[1] + this.m1[1] * k + inl; l += .4 * l * Math.abs(l) + .22 * l * l; r += .4 * r * Math.abs(r) + .22 * r * r; // a little grit, so that small phone speakers can tell the low notes
      let x = 0; if (o.turbo && (spool > .02 || this.blow > .002)) { this.wob += .0004 * (w - this.wob); this.ph[0] += tf * (1 + this.wob * 2); this.hs += .42 * (w - this.hs); x += (Math.sin(this.ph[0]) + .3 * Math.sin(this.ph[0] * 1.53)) * wh + (w - this.hs) * hiss * .55; if (this.blow > .002) { this.bt += 1 / sr; const fl = o.flutter ? .45 + .55 * Math.max(0, Math.sin(this.bt * TAU * (26 - this.bt * 18))) : 1; x += (this.hs * .8 + (w - this.hs) * .3) * this.blow * fl * o.turbo * .16; this.blow *= 1 - 1 / (.15 * sr); } }
      if (el) { this.ph[1] += ef; x += (Math.sin(this.ph[1]) + .4 * Math.sin(this.ph[1] * 2.01)) * el; }
      if (tick) { if (this.fired) { this.ti = 1; this.fired = 0; } this.ti *= 1 - 1 / (.0016 * sr); x += (w - this.n1) * this.ti * tick; }
      if (crank) { this.ph[2] += TAU * (188 + 40 * Math.sin(this.abs * TAU * 4)) / sr; const s = this.ph[2] % TAU / Math.PI - 1; x += (s * .5 + this.n1 * .35) * crank * .11; }
      if (this.ph[0] > 6e5) this.ph[0] %= TAU * 100; if (this.ph[1] > 6e5) this.ph[1] %= TAU * 100;
      const dl = l - this.di[0] + .9975 * this.dc[0]; this.di[0] = l; this.dc[0] = dl; const dr = r - this.di[1] + .9975 * this.dc[1]; this.di[1] = r; this.dc[1] = dr;
      const u = dl * .78 + dr * .22 + x, v = dr * .78 + dl * .22 + x; L[i] = u / Math.sqrt(1 + u * u) * gain; Rr[i] = v / Math.sqrt(1 + v * v) * gain; sum += Math.abs(L[i]);
    }
    if (this.abs > 1e6) { const s = Math.floor(this.abs) - 1; this.abs -= s; for (const e of this.ev) { e.n -= s; e.next -= s; } } this.lvl = sum / n; if (!(this.lvl < 10)) this.alive = false; return this.alive;
  }
}
registerProcessor('nsmm-engine', Engine);
