// Widescreen on phones: full screen and landscape lock on the first tap, a rotate prompt where the browser cannot lock,
// and a field of view that adapts smoothly while the phone turns.
const TOUCH = matchMedia('(pointer:coarse)').matches, root = document.documentElement, $ = id => document.getElementById(id);
const upright = matchMedia('(orientation:portrait)'), can = !!(root.requestFullscreen || root.webkitRequestFullscreen), app = matchMedia('(display-mode:fullscreen)').matches || matchMedia('(display-mode:standalone)').matches || navigator.standalone;
export const view = { touch: TOUCH, can, waiting: false, onRotate: [],
  get full() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  get wide() { return innerWidth > innerHeight; },
  // both calls may be refused (desktop browsers, iPhone Safari, a tab without permission); the rotate prompt covers those
  async enter() {
    try { if (!view.full) await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen?.()); } catch { /* not allowed here */ }
    try { await screen.orientation?.lock?.('landscape'); } catch { /* only some phones can lock */ }
  },
  async leave() { try { screen.orientation?.unlock?.(); await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen?.()); } catch { /* already out */ } },
  toggle() { return view.full ? view.leave() : view.enter(); },
};
// the first tap anywhere: a touch only counts as a user gesture once the finger lifts
if (TOUCH) { let done = false; const go = e => { if (done || e.pointerType === 'mouse') return; done = true; removeEventListener('pointerup', go, true); removeEventListener('touchend', go, true); if (!app) view.enter(); }; addEventListener('pointerup', go, true); addEventListener('touchend', go, true); }

/* ---- rotate prompt: the picture is shown by the media query in index.html, this only pauses the game behind it ---- */
let skip = false; const check = () => { view.waiting = TOUCH && upright.matches && !skip; document.body.classList.toggle('upright', skip); for (const f of view.onRotate) f(); };
upright.addEventListener('change', check); $('rotGo').onclick = () => view.enter(); $('rotSkip').onclick = () => { skip = true; check(); }; check();
$('rotTip').textContent = can ? 'Tap the button, or turn your phone sideways.' : 'Turn your phone sideways. If nothing happens, switch off the rotation lock first. Tip: Share, then Add to Home Screen, plays it without the browser bars.';

/* ---- field of view: very wide screens would show tiny people, upright ones would crop them ---- */
let k = 0; const R = Math.PI / 360;
export function fitFov(v, aspect, dt = 1) { const want = aspect > 1.78 ? 1 - .5 * (1 - 1.78 / aspect) : aspect < 1.2 ? 1 + (1.2 - aspect) * .38 : 1; k = k ? k + (want - k) * (1 - Math.exp(-dt * 9)) : want; if (Math.abs(want - k) < .002) k = want; return Math.round(Math.atan(Math.tan(v * R) * k) / R * 50) / 50; }

/* ---- size of the game area: watched directly, because phones report the old window size for a moment after turning ---- */
export function watchSize(resize) { let q = 0; const ask = () => { q ||= requestAnimationFrame(() => { q = 0; resize(); }); }; new ResizeObserver(ask).observe($('stage')); addEventListener('resize', ask); for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, ask); screen.orientation?.addEventListener?.('change', () => { ask(); setTimeout(ask, 250); }); visualViewport?.addEventListener('resize', ask); }
