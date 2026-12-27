// Comic speech bubbles that float over heads, and small joke cards. Plain page elements that follow a point in the world.
import * as T from 'three';
import { camera } from './gfx.js';
import { ic } from './icons.js';
import { esc } from './ui.js';
const box = document.createElement('div'); box.id = 'bubs'; document.body.append(box); const list = [], v = new T.Vector3(), card = document.createElement('div'); card.id = 'joke'; card.className = 'glass'; card.setAttribute('role', 'status'); document.body.append(card); let cardT = 0;
// who: a key, so one person never has two bubbles; at(v) writes the point above the head; cls: tiny, loud, pop
export function bubble(who, text, at, { life = 3.2, cls = '' } = {}) { let b = list.find(q => q.who === who); if (!b) { const el = document.createElement('div'); box.append(el); list.push(b = { who, el }); } b.at = at; b.t = life; b.el.className = 'bub ' + cls; b.el.textContent = text; b.el.style.animation = 'none'; void b.el.offsetWidth; b.el.style.animation = ''; return b; }
export const hushBubble = who => { const b = list.find(q => q.who === who); if (b) b.t = Math.min(b.t, .2); };
export const talking = who => list.some(q => q.who === who);
// a card in the upper middle that explains the joke and leaves by itself; it never takes the controls away
export function joke(icon, title, text, life = 4.6) { card.innerHTML = `${ic(icon)}<div><b>${esc(title)}</b><span>${esc(text)}</span></div>`; card.classList.remove('show'); void card.offsetWidth; card.classList.add('show'); cardT = life; }
card.addEventListener('click', () => { cardT = 0; });
// the bars at the top of the screen, measured now and then, so a bubble slides under them instead of behind them
let bars = [], look = 0;
const roof = (l, r) => bars.reduce((m, q) => (q.right > l && q.left < r ? Math.max(m, q.bottom) : m), 8) + 8;
export function drawBubbles(dt) {
  if (list.length && (look -= dt) <= 0) { look = .25; bars = ['tl', 'tc', 'tr', 'joke', 'ping'].map(k => document.getElementById(k)).filter(e => e && (!/joke|ping/.test(e.id) || e.classList.contains('show'))).map(e => e.getBoundingClientRect()).filter(q => q.width && q.bottom < innerHeight * .55); }
  if (cardT > 0 && (cardT -= dt) <= 0) card.classList.remove('show');
  for (let i = list.length; i--;) { const b = list[i]; if ((b.t -= dt) <= 0) { b.el.remove(); list.splice(i, 1); continue; } b.at(v); const d = v.distanceTo(camera.position); v.project(camera); const on = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.2 && d < 26; b.el.style.opacity = on ? Math.min(1, b.t * 5) : 0; if (!on) continue; const w = b.w ??= b.el.offsetWidth, h = b.h ??= b.el.offsetHeight, x = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, (v.x + 1) / 2 * innerWidth)), y = Math.max(h + roof(x - w / 2, x + w / 2), Math.min(innerHeight - 20, (1 - v.y) / 2 * innerHeight)); b.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; b.w = b.h = null; }
}
