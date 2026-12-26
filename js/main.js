import './net.js';
import { loadSky, gfx } from './gfx.js';
import { loadAssets } from './assets.js';
import { loadGI } from './house.js';
const bar = document.getElementById('lbar'), txt = document.getElementById('ltxt'), box = document.getElementById('load'), T = window.__times = {}, mark = n => { T[n] = Math.round(performance.now()); };
try {
  await Promise.all([loadSky(), loadGI(), loadAssets(p => { bar.style.width = p * 60 + '%'; })]); mark('assets');
  txt.textContent = 'Planting trees'; await new Promise(r => setTimeout(r, 30));
  const game = await import('./game.js'); mark('build'); txt.textContent = 'Turning on the lights';
  await gfx.compile(p => { bar.style.width = 60 + p * 35 + '%'; }); mark('compile'); game.start(); await gfx.warm(); mark('warm');
  box.style.opacity = 0; setTimeout(() => box.remove(), 700); window.__ready = true;
} catch (e) { console.error(e); txt.textContent = /fetch|load/i.test(e.message) ? 'The download was interrupted. Please refresh the page to try again.' : 'Could not start: ' + e.message; window.__fail = e.stack || String(e); }
