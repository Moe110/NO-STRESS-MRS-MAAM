// The full picture is never turned down in secret. When it really is too slow, this says why and lets the player choose
import { gfx } from './gfx.js';
import { QUAL, CHIP } from './materials.js';

export function watchSpeed() {
  if (QUAL.lite || new URLSearchParams(location.search).has('fixed')) return; const get = k => { try { return localStorage.getItem(k); } catch { return null; } }, set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } }; if (get('slowtip') === CHIP + QUAL.low) return;
  let t0 = performance.now(), last = t0, n = 0; const gaps = [], mid = () => gaps.sort((a, b) => a - b)[gaps.length >> 1]; // the middle frame counts, not the average: hitches while the cars load are not a slow chip
  const f = t => { if (document.hidden || gfx.cap || t - last > 6000) { t0 = t; n = 0; gaps.length = 0; } gaps.push(t - last); last = t; n++; if (gfx.auto && !QUAL.full && !QUAL.low && gfx.level < gfx.levels && t - t0 > 6000) { t0 = t; n = 0; gaps.length = 0; } /* first let the picture adapt by itself */ if (t - t0 > 6000) { const m = mid(); if (m > 40) return tell(1000 / m); t0 = t; n = 0; gaps.length = 0; } requestAnimationFrame(f); }; requestAnimationFrame(f);
  function tell(fps) {
    const pc = QUAL.small && /Windows/.test(navigator.userAgent), d = document.createElement('div'); d.className = 'glass'; d.id = 'slowtip'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'The game is running slowly');
    d.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:30;width:min(400px,calc(100vw - 28px));max-height:calc(100% - 28px);overflow:auto;border-radius:24px;padding:18px;font-size:14px;line-height:1.45;--glass:rgba(30,26,24,.9)';
    d.innerHTML = `<b style="font-size:17px">Running at ${Math.max(1, Math.round(fps))} ${fps < 1.5 ? "frame" : "frames"} per second</b><p style="margin:8px 0">` + (pc ? 'The browser is using the small graphics chip in this computer. If it also has a stronger one, switch over for full graphics at full speed:</p><ol style="margin:0;padding-left:20px"><li>Plug the computer in</li><li>Open Windows Settings, System, Display, Graphics</li><li>Add this browser, choose High performance</li><li>Close every browser window and open the game again</li></ol>' : 'Full graphics are heavy for this device. Light graphics run faster and look simpler.</p>') + '<div class="row"><button data-a="low">Use light graphics</button><button class="main" data-a="keep">Keep full graphics</button></div><p style="margin:10px 0 0;opacity:.7;font-size:12px">You can change this any time in Settings, Graphics quality.</p>';
    d.onclick = e => { const a = e.target.closest('button')?.dataset.a; if (!a) return; if (a === 'low') { set('quality', 'low'); location.reload(); } else { set('slowtip', CHIP + QUAL.low); d.remove(); } }; document.body.append(d);
  }
}
