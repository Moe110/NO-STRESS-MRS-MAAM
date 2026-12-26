// Downloads go through here: a few at a time, and a busy or dropped answer is tried again instead of stopping the game.
const real = window.fetch.bind(window), MAX = 8, TRIES = 7, queue = []; let busy = 0;
const wait = ms => new Promise(r => setTimeout(r, ms));
export const pause = i => Math.min(8000, 500 * 2 ** i) * (.75 + Math.random() * .5);
const enter = () => busy < MAX ? (busy++, Promise.resolve()) : new Promise(r => queue.push(r));
const leave = () => { const next = queue.shift(); if (next) next(); else busy--; };
window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, location.href), method = init?.method || input.method || 'GET';
  if (url.origin !== location.origin || !url.protocol.startsWith('http') || method !== 'GET') return real(input, init);
  for (let i = 0; ; i++) {
    await enter(); let res, err;
    try { res = await real(input, init); } catch (e) { err = e; } finally { leave(); }
    if (res && res.status !== 429 && res.status < 500) return res;
    if (err?.name === 'AbortError' || i >= TRIES - 1) { if (err) throw err; return res; }
    await wait(pause(i));
  }
};
