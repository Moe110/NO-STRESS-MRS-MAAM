// Sounds she adds herself, from files on her own phone or computer. They are kept in this browser only: nothing is uploaded and nothing is part of the game.
import { save, keep } from './save.js';
import { decode } from './audio.js';

// loud and quiet recordings are brought to about the same loudness
const even = b => { const d = b.getChannelData(0), s = Math.max(1, d.length / 40000 | 0); let q = 0, n = 0, k = 0; for (let i = 0; i < d.length; i += s) { const v = Math.abs(d[i]); k = Math.max(k, v); if (v > .01) { q += v * v; n++; } } b.level = n ? Math.min(3, .11 / Math.sqrt(q / n), .8 / k) : 1; return b; };
let list = [], db = null, rev = 0; const buf = new Map(), busy = new Map(), MAX = 6e6;
const open = () => db ??= new Promise((ok, no) => { const r = indexedDB.open('nsmm-sounds', 1); r.onupgradeneeded = () => r.result.createObjectStore('s', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), run = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('s', mode), r = f(t.objectStore('s')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
export const mine = {
  get list() { return list; }, get rev() { return rev; }, get when() { return save.snd; },
  async load() { try { list = (await run('readonly', s => s.getAll())).map(({ id, name, size }) => ({ id, name, size })); } catch { list = []; } rev++;
    // at home, serve.py lists the sound files that lie in her folders; the page on the internet never asks
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) try { const r = await fetch('my-sounds/list.json'); if (r.ok) { list.push(...(await r.json()).map(f => ({ id: 'u:' + f.path, name: f.path.split('/').pop().replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 40), file: f.path.split('/').pop(), size: f.size, local: 1 }))); rev++; } } catch { /* no folder */ }
    for (const k in save.snd) if (save.snd[k] !== '-' && !(save.snd[k].startsWith('u:') && !list.some(q => q.local)) && !list.some(q => q.id === save.snd[k])) delete save.snd[k]; },
  // unpacked when it is first needed; the ones that belong to a moment are unpacked with the first touch, so they play without a delay
  buffer: id => (id && buf.get(id)) || null,
  ready(id) { if (buf.has(id)) return Promise.resolve(buf.get(id)); if (!busy.has(id)) busy.set(id, (id.startsWith('u:') ? fetch('my-sounds/' + id.slice(2).split('/').map(encodeURIComponent).join('/')).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }) : run('readonly', s => s.get(id)).then(r => r.data.slice(0))).then(decode).then(b => { buf.set(id, even(b)); return b; }).catch(() => null).finally(() => busy.delete(id))); return busy.get(id); },
  // returns what went wrong, or an empty string
  async add(files) { let bad = ''; for (const f of files) { if (f.size > MAX) { bad = f.name + ' is too big. 6 MB is the most'; continue; } try { const data = await f.arrayBuffer(), b = await decode(data.slice(0)), id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 40) || 'My sound'; await run('readwrite', s => s.put({ id, name, size: f.size, data })); buf.set(id, even(b)); list.push({ id, name, size: f.size }); rev++; } catch (e) { bad = e?.name === 'QuotaExceededError' ? 'this browser has no room left' : f.name + ' is not a sound this browser can play'; } } return bad; },
  async drop(id) { await run('readwrite', s => s.delete(id)).catch(() => {}); list = list.filter(q => q.id !== id); rev++; buf.delete(id); for (const k in save.snd) if (save.snd[k] === id) delete save.snd[k]; keep(); },
  put(moment, id) { if (id) { save.snd[moment] = id; if (id !== '-') this.ready(id); } else delete save.snd[moment]; keep(); },
};
