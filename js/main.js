import { loadSky } from './gfx.js';
import { loadAssets } from './assets.js';
const bar = document.getElementById('lbar'), txt = document.getElementById('ltxt'), box = document.getElementById('load');
try {
  await Promise.all([loadSky(), loadAssets(p => { bar.style.width = p * 100 + '%'; })]);
  txt.textContent = 'planting trees…'; await new Promise(r => setTimeout(r, 30));
  await import('./game.js'); txt.textContent = 'warming up the graphics…'; await window.__game.gfx.warm(); box.style.opacity = 0; setTimeout(() => box.remove(), 700); window.__ready = true;
} catch (e) { console.error(e); txt.textContent = 'could not start: ' + e.message; window.__fail = e.stack || String(e); }
