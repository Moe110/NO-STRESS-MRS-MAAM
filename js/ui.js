// One glass sheet used by every panel: a side drawer on wide screens, a bottom sheet on phones.
import { ic } from './icons.js';
import { ui as tick } from './audio.js';
const el = document.createElement('section'); el.id = 'sheet'; el.className = 'glass'; el.setAttribute('role', 'dialog'); document.body.append(el);
let cur = null;
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const ui = {
  get open() { return cur?.id || ''; }, get free() { return !!cur?.free; },
  // o: id, title, body() -> html, on(action, arg, element), close(), free (walking stays possible), tabs [[key, label]], tab
  show(o) { if (cur && cur.id !== o.id) { const c = cur; cur = null; c.close?.(); } cur = o; o.tab ??= o.tabs?.[0][0]; el.setAttribute('aria-label', o.title); document.body.classList.add('modal'); document.body.classList.toggle('walk', !!o.free); el.classList.toggle('low', !!o.low); this.refresh(true); el.classList.contains('open') || tick('open'); el.classList.add('open'); },
  close() { if (!cur) return; const c = cur; cur = null; tick('close'); el.classList.remove('open'); document.body.classList.remove('modal', 'walk'); c.close?.(); },
  refresh(top) { if (!cur) return; const b = el.querySelector('.sbody'), y = top ? 0 : b?.scrollTop || 0; el.innerHTML = `<header><h2>${esc(cur.title)}</h2>${cur.head?.() || ''}<button class="ico" data-a="close" aria-label="Close">${ic('x')}</button></header>${cur.tabs ? `<nav class="tabs">${cur.tabs.map(([k, n]) => `<button data-a="tab" data-v="${k}" class="${k === cur.tab ? 'on' : ''}">${n}</button>`).join('')}</nav>` : ''}<div class="sbody">${cur.body(cur.tab)}</div>`; { const n = el.querySelector('.tabs'), o = n?.querySelector('.on'); if (o) n.scrollLeft = o.offsetLeft - n.offsetLeft - (n.clientWidth - o.clientWidth) / 2; } el.querySelector('.sbody').scrollTop = y; cur.after?.(el); },
};
const fire = e => { const b = e.target.closest('[data-a]'); if (!b || !cur || b.disabled) return; const a = b.dataset.a; if ((b.type === 'range' || b.type === 'color') && e.type === 'click') return; if (a === 'close') return ui.close(); if (a === 'tab') { cur.tab = b.dataset.v; cur.onTab?.(cur.tab); return ui.refresh(true); } cur.on?.(a, b.type === 'range' ? +b.value : b.type === 'color' ? parseInt(b.value.slice(1), 16) : b.dataset.v, b); };
el.addEventListener('click', fire); el.addEventListener('input', fire); el.addEventListener('pointerdown', e => e.stopPropagation());
export const tile = (icon, label, sub, a, v, o = {}) => `<button class="tile ${o.on ? 'on' : ''}" data-a="${a}" data-v="${esc(v)}" ${o.off ? 'disabled' : ''}>${icon[0] === '<' ? icon : ic(icon)}<span>${esc(label)}</span>${sub ? `<small>${sub}</small>` : ''}</button>`;
export const price = n => (n ? `<i class="pr">${ic('coins')}${n}</i>` : '');
export const swatch = (hex, a, on, n) => `<button class="sw1 ${on ? 'on' : ''}" data-a="${a}" data-v="${hex}" aria-label="${n || 'colour'}" style="--c:${hex ? '#' + (+hex).toString(16).padStart(6, '0') : 'linear-gradient(135deg,#8b8f96 50%,#5f7fa8 50%)'}"></button>`;
// little floating gains next to the status chip
const pop = document.createElement('div'); pop.id = 'pop'; document.body.append(pop);
export function gain(icon, text) { const d = document.createElement('div'); d.className = 'glass'; d.innerHTML = ic(icon) + `<b>${esc(text)}</b>`; pop.append(d); while (pop.children.length > 4) pop.firstChild.remove(); setTimeout(() => d.remove(), 2600); }
