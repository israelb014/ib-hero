// Gameplay cover (1280x720) for the IB Games portal: a perfect player mid-song with star power on.
import { preview } from 'vite';
import { launch } from './browser.mjs';
const out = process.argv[2] || 'public/cover.jpg';
const server = await preview({ preview: { port: 4333, strictPort: true }, logLevel: 'warn' });
const b = await launch();
const page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.goto('http://localhost:4333/ib-hero/play/');
await page.locator('#nav [data-go=library]').click();
await page.locator('[data-tab=builtin]').click();
await page.locator('.song[data-key="b:asphalt"]').click();
await page.locator('[data-d=hard]').click();
await page.waitForFunction(() => window.__ibhero);
await page.evaluate(() => {
  const H = window.__ibhero; const notes = H.notes, keys = H.keys; let i = 0; const ups = [];
  const send = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true }));
  setInterval(() => { const t = H.songTime(); while (i < notes.length && t >= notes[i].t - 0.004) { const n = notes[i++]; send('keydown', keys[n.lane]); ups.push({ at: n.t + Math.max(n.dur, 0.04), c: keys[n.lane] }); }
    for (let k = ups.length - 1; k >= 0; k--) if (t >= ups[k].at) { send('keyup', ups[k].c); ups.splice(k, 1); } }, 1);
});
await page.waitForFunction(() => window.__ibhero.scorer.star >= 0.5, null, { timeout: 120000 });
await page.keyboard.press('Space');
await page.waitForTimeout(2200);
await page.screenshot({ path: out, type: 'jpeg', quality: 88 });
await b.close();
await new Promise((r) => server.httpServer.close(r));
console.log('cover ->', out);
