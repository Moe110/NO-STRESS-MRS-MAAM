// Her phone: a soundboard with every sound of the sea, her own sounds from her own files, and which sound belongs to which moment.
import { ui, esc } from './ui.js';
import { ic } from './icons.js';
import { ctx } from './audio.js';
import { save, keep } from './save.js';
import { mine } from './mysounds.js';
import { SOUNDS, MOMENTS, board, hushBoard } from './seasound.js';

let hot = '', note = '', busy = false, timer = 0; const file = Object.assign(document.createElement('input'), { type: 'file', accept: 'audio/*,.mp3,.wav,.ogg,.m4a,.aac', multiple: true, hidden: true }); document.body.append(file);
const key = (id, icon, name) => `<button class="tile pad1 ${hot === id ? 'on' : ''}" data-a="play" data-v="${id}">${ic(icon)}<span>${esc(name)}</span></button>`;
file.onchange = async () => { const l = [...file.files]; file.value = ''; if (!l.length) return; busy = true; note = ''; ui.open === 'phone' && ui.refresh(); note = await mine.add(l); busy = false; ui.open === 'phone' && ui.refresh(); };
const phone = { id: 'phone', title: 'Phone', tabs: [['board', 'Soundboard'], ['mine', 'My sounds'], ['when', 'Moments']],
  head: () => `<button class="ico" data-a="stop" aria-label="Stop the sound">${ic('square-stop')}</button>`,
  body(t) {
    if (t === 'mine') return `<div class="row"><button class="main" data-a="add" ${busy ? 'disabled' : ''}>${ic('plus')}${busy ? 'Adding' : 'Add sounds from this device'}</button></div>${note ? `<p class="note">${esc(note)}</p>` : ''}${mine.list.length ? `<div class="tiles two">${mine.list.map(s => `<div class="own">${key(s.id, 'music', s.name)}<button class="ico" data-a="drop" data-v="${s.id}" aria-label="Remove ${esc(s.name)}">${ic('trash-2')}</button></div>`).join('')}</div>` : ''}<p class="note">MP3, WAV, OGG or M4A, up to 6 MB each. They stay in this browser on this device and are never uploaded.</p>`;
    if (t === 'when') return `<p class="note">Choose what plays at each moment under the sea.</p>${Object.entries(MOMENTS).map(([k, [n, d]]) => `<label class="line flat pickl"><span><b>${esc(n)}</b></span><select data-m="${k}"><option value="">${esc(SOUNDS[d][0])}</option>${mine.list.map(s => `<option value="${s.id}" ${save.snd[k] === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select><button class="ico" data-a="try" data-v="${k}" aria-label="Listen">${ic('play')}</button></label>`).join('')}${mine.list.length ? '' : '<p class="note">Add your own sounds first, then they can be chosen here.</p>'}`;
    const by = {}; for (const [id, [n, i, g]] of Object.entries(SOUNDS)) (by[g] ??= []).push(key(id, i, n)); return Object.entries(by).map(([g, l]) => `<h3>${g}</h3><div class="tiles two">${l.join('')}</div>`).join('') + (mine.list.length ? `<h3>My sounds</h3><div class="tiles two">${mine.list.map(s => key(s.id, 'music', s.name)).join('')}</div>` : ''); },
  after(el) { el.querySelectorAll('select[data-m]').forEach(s => { s.onchange = () => { mine.put(s.dataset.m, s.value); }; }); },
  on(a, v, b) { ctx(); if (a === 'add') return file.click(); if (a === 'stop') { hot = ''; hushBoard(); return ui.refresh(); } if (a === 'drop') { hushBoard(); return mine.drop(v).then(() => ui.refresh()); } const id = a === 'try' ? save.snd[v] || MOMENTS[v][1] : v; board(id); if (a === 'play') { document.querySelectorAll('#sheet .pad1.on').forEach(q => q.classList.remove('on')); b.classList.add('on'); hot = id; clearTimeout(timer); timer = setTimeout(() => { hot = ''; b.classList.remove('on'); }, 900); } },
  close() { hushBoard(); hot = ''; } };
export const openPhone = tab => { if (tab) phone.tab = tab; ui.show(phone); };
mine.load(); addEventListener('pointerdown', () => { ctx(); mine.warm(); }, { once: true });
