// Sounds she adds herself, from files on her own phone or computer. They are kept in this browser only: nothing is uploaded and nothing is part of the game.
import { save, keep } from './save.js';
import { decode } from './audio.js';

// loud and quiet recordings are brought to about the same loudness
const even = b => { const d = b.getChannelData(0), s = Math.max(1, d.length / 40000 | 0); let q = 0, n = 0, k = 0; for (let i = 0; i < d.length; i += s) { const v = Math.abs(d[i]); k = Math.max(k, v); if (v > .01) { q += v * v; n++; } } b.level = n ? Math.min(3, .11 / Math.sqrt(q / n), .8 / k) : 1; return b; };
let list = [], db = null, rev = 0; const buf = new Map(), busy = new Map(), MAX = 6e6;
const BASE = { 'a:': 'assets/sounds/spongebob/', 'u:': 'my-sounds/' }, raw = new Map(), bytes = id => { let p = raw.get(id); raw.delete(id); return p ??= fetch(BASE[id.slice(0, 2)] + id.slice(2).split('/').map(encodeURIComponent).join('/')).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }); };
const open = () => db ??= new Promise((ok, no) => { const r = indexedDB.open('nsmm-sounds', 1); r.onupgradeneeded = () => r.result.createObjectStore('s', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), run = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('s', mode), r = f(t.objectStore('s')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
export const mine = {
  get list() { return list; }, get rev() { return rev; }, get when() { return save.snd; },
  async load() { try { list = (await run('readonly', s => s.getAll())).map(({ id, name, size }) => ({ id, name, size })); } catch { list = []; } rev++;
    // the sounds that came with this copy of the game, and at home also those in the my-sounds folder beside it
    const names = new Set(), read = async (base, k) => { try { const r = await fetch(base + 'list.json'); if (r.ok) for (const f of await r.json()) { const file = f.path.split('/').pop(); if (names.has(file)) continue; names.add(file); list.push({ id: k + f.path, name: file.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 40), file, size: f.size, local: 1 }); } } catch { /* no folder */ } };
    await read(BASE['a:'], 'a:'); if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) await read(BASE['u:'], 'u:'); rev++;
    for (const k in save.snd) if (save.snd[k] !== '-' && !(/^[au]:/.test(save.snd[k]) && !list.some(q => q.local)) && !list.some(q => q.id === save.snd[k])) delete save.snd[k]; },
  // unpacked when it is first needed; the ones that belong to a moment are unpacked with the first touch, so they play without a delay
  buffer: id => (id && buf.get(id)) || null,
  ready(id) { if (buf.has(id)) return Promise.resolve(buf.get(id)); if (!busy.has(id)) busy.set(id, (/^[au]:/.test(id) ? bytes(id) : run('readonly', s => s.get(id)).then(r => r.data.slice(0))).then(decode).then(b => { buf.set(id, even(b)); return b; }).catch(() => null).finally(() => busy.delete(id))); return busy.get(id); },
  // downloads the files before the first touch, one after the other so the game itself comes first. Only a touch may start the sound on a phone; then they are already here
  async fetchAll() { for (const s of [...list]) if (s.local && (s.size || 0) < 7e5 && !buf.has(s.id) && !busy.has(s.id) && !raw.has(s.id)) { const p = bytes(s.id); raw.set(s.id, p); await p.catch(() => raw.delete(s.id)); } },
  // returns what went wrong, or an empty string
  async add(files) { let bad = ''; for (const f of files) { if (f.size > MAX) { bad = f.name + ' is too big. 6 MB is the most'; continue; } try { const data = await f.arrayBuffer(), b = await decode(data.slice(0)), id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 40) || 'My sound'; await run('readwrite', s => s.put({ id, name, size: f.size, data })); buf.set(id, even(b)); list.push({ id, name, size: f.size }); rev++; } catch (e) { bad = e?.name === 'QuotaExceededError' ? 'this browser has no room left' : f.name + ' is not a sound this browser can play'; } } return bad; },
  async drop(id) { await run('readwrite', s => s.delete(id)).catch(() => {}); list = list.filter(q => q.id !== id); rev++; buf.delete(id); for (const k in save.snd) if (save.snd[k] === id) delete save.snd[k]; keep(); },
  put(moment, id) { if (id) { save.snd[moment] = id; if (id !== '-') this.ready(id); } else delete save.snd[moment]; keep(); },
};
