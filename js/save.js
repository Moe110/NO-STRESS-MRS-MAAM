// One small save slot in the browser: money, needs, wardrobe, car, furniture, finds and photos.
const KEY = 'nsmm-save', DEF = { v: 1, coins: 60, hour: 10, rain: 0, needs: {}, mood: [], car: { col: 0xa30d12, fin: 0, rim: 0, rimCol: 0xc9ccd0, tint: .42, open: false }, wear: { day: { top: 0, bot: 0, pat: 0 }, swim: { top: 0x1e6f7d, bot: 0x17343c, pat: 3 }, night: { top: 0xb9a4cf, bot: 0xb9a4cf, pat: 1 }, hair: 0 }, items: [], found: [], photos: [], wall: [], friends: {}, pets: {}, jobs: {}, own: [], day: 1, set: { routine: true, freeze: false, saver: false, wardrobe: true } };
let s; try { s = JSON.parse(localStorage.getItem(KEY)); } catch { /* private mode: play without saving */ }
const merge = (d, o) => { for (const k in d) if (o[k] === undefined || o[k] === null) o[k] = structuredClone(d[k]); else if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) merge(d[k], o[k]); return o; };
export const save = merge(DEF, s && s.v === 1 ? s : {});
export const before = []; let timer = 0;
const write = () => { timer = 0; before.forEach(f => f()); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { while (save.photos.length > 4) { save.photos.splice(0, 2); try { localStorage.setItem(KEY, JSON.stringify(save)); return; } catch { /* still too big */ } } } };
export function keep(now) { if (now) { clearTimeout(timer); write(); } else timer ||= setTimeout(write, 1500); }
export function reset() { clearTimeout(timer); timer = 1e9; try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } location.reload(); }
