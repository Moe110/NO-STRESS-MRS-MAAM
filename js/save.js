// One small save slot in the browser: money, needs, wardrobe, car, furniture, finds and photos.
const KEY = 'nsmm-save', DEF = { v: 1, coins: 60, hour: 10, rain: 0, needs: {}, mood: [], ver: 0, car: { col: 0xb4b8bd, fin: 0, rim: 0, rimCol: 0x141416, tint: .42, open: false, fade: false }, wear: { day: { top: 0, bot: 0, pat: 0, t: 'tee', tc: 0, b: 'jeans', bc: 0, d: '', dc: 0xd8a9b4, l: '', lc: 0xe9dcc6, s: 'sneak', sc: 0x5b3a28, x: [], g: 0 }, swim: { top: 0x1e6f7d, bot: 0x17343c, pat: 3, k: 0 }, night: { top: 0xb9a4cf, bot: 0xb9a4cf, pat: 1, k: 0, robe: 0 }, hair: 0 }, items: [], found: [], photos: [], wall: [], friends: {}, pets: {}, jobs: {}, own: [], day: 1, sea: { with: ['leka', 'Lexi'], jelly: 0, hunt: 0, got: [], grill: 0, done: {}, been: 0, band: 1 }, snd: {}, set: { routine: true, freeze: false, saver: false, wardrobe: true } };
let s; try { s = JSON.parse(localStorage.getItem(KEY)); } catch { /* private mode: play without saving */ }
const merge = (d, o) => { for (const k in d) if (o[k] === undefined || o[k] === null) o[k] = structuredClone(d[k]); else if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) merge(d[k], o[k]); return o; };
export const save = merge(DEF, s && s.v === 1 ? s : {});
// older saves
if (save.ver < 2) save.ver = 2;
if (save.ver < 3) { save.ver = 3; const d = save.wear.day; d.tc = d.top || 0; d.bc = d.bot || 0; }
if (save.ver < 4) { save.ver = 4; save.car = structuredClone(DEF.car); } // the Porsche
// she never runs out of money: the purse always reads as endless, whatever is spent or earned
delete save.coins; Object.defineProperty(save, 'coins', { get: () => Infinity, set() {}, enumerable: false });
// the dog has a new name; keep what she was wearing
if (save.pets.Goldie !== undefined) { save.pets.Lexi ??= save.pets.Goldie; delete save.pets.Goldie; }
export const before = []; let timer = 0;
const write = () => { timer = 0; before.forEach(f => f()); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { while (save.photos.length > 4) { save.photos.splice(0, 2); try { localStorage.setItem(KEY, JSON.stringify(save)); return; } catch { /* still too big */ } } } };
export function keep(now) { if (now) { clearTimeout(timer); write(); } else timer ||= setTimeout(write, 1500); }
export function reset() { clearTimeout(timer); timer = 1e9; try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } location.reload(); }
