// End-to-end test on the production web build (vite preview + Chrome).
//  1. home loads  2. settings persist across reload  3. online search returns results
//  4. a built-in song plays start to finish with a simulated perfect player and reaches results with grade S.
// Usage: node scripts/e2e.mjs [songId]   (needs `npm run build` first)
import { preview } from 'vite';
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';

const SHOTS = 'shots/e2e';
mkdirSync(SHOTS, { recursive: true });
const server = await preview({ preview: { port: 4331, strictPort: true }, logLevel: 'warn' });
const BASE = 'http://localhost:4331/ib-hero/play/';
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
let failed = 0;
const step = async (name, fn) => {
  const t = Date.now();
  try { await fn(); console.log(`PASS ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)`); }
  catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); await page.screenshot({ path: `${SHOTS}/fail-${name.replace(/\W+/g, '_')}.png` }).catch(() => {}); }
};

await step('home loads', async () => {
  await page.goto(BASE);
  await page.getByRole('button', { name: 'שחק' }).waitFor({ timeout: 15000 });
  await page.locator('#nav').waitFor();
  const dir = await page.evaluate(() => document.documentElement.dir);
  if (dir !== 'rtl') throw new Error('dir is ' + dir);
  await page.screenshot({ path: `${SHOTS}/home.png` });
});

await step('settings persist', async () => {
  await page.goto(BASE);
  await page.locator('#nav [data-go=profile]').click();
  await page.locator('[data-set]').click();
  await page.locator('input[data-k=speed]').fill('1.4');
  await page.locator('input[data-k=speed]').dispatchEvent('change');
  await page.locator('[data-switch=noFail]').click();
  await page.waitForTimeout(300);
  await page.reload();
  await page.locator('#nav [data-go=profile]').click();
  await page.locator('[data-set]').click();
  const v = await page.locator('input[data-k=speed]').inputValue();
  const nf = await page.locator('[data-switch=noFail]').getAttribute('aria-checked');
  if (v !== '1.4' || nf !== 'true') throw new Error(`speed=${v} noFail=${nf}`);
  // restore defaults for the gameplay test
  await page.locator('input[data-k=speed]').fill('1');
  await page.locator('input[data-k=speed]').dispatchEvent('change');
  await page.locator('[data-switch=noFail]').click();
  await page.waitForTimeout(200);
});

await step('online search returns results', async () => {
  await page.goto(BASE);
  await page.locator('#nav [data-go=library]').click();
  await page.locator('[data-tab=archive]').click();
  await page.locator('.song').first().waitFor({ timeout: 30000 });
  const n = await page.locator('.song').count();
  if (n < 1) throw new Error('no results');
  await page.locator('.searchbar input').fill('rock');
  await page.locator('.searchbar input').press('Enter');
  await page.locator('.song').first().waitFor({ timeout: 30000 });
  console.log(`   archive results: ${await page.locator('.song').count()}`);
});

await step('my file -> on-device chart', async () => {
  await page.goto(BASE);
  await page.locator('#nav [data-go=library]').click();
  await page.locator('[data-tab=files]').click();
  const t0 = Date.now();
  await page.locator('.upload input[type=file]').setInputFiles('public/songs/asphalt.ogg');
  await page.locator('.analyze').waitFor({ timeout: 10000 });
  await page.locator('[data-d=easy]').waitFor({ timeout: 60000 });
  const counts = await page.locator('.diff .mute .ltr').allTextContents();
  console.log(`   analysed in ${((Date.now() - t0) / 1000).toFixed(1)}s, notes per difficulty: ${counts.join(' / ')}`);
  if (counts.length !== 4 || counts.some((c) => !(+c > 20))) throw new Error('bad chart ' + counts);
  await page.screenshot({ path: `${SHOTS}/myfile-difficulty.png` });
  await page.locator('#nav [data-go=library]').click();
  await page.locator('[data-tab=files]').click();
  await page.locator('.recent .song').first().waitFor();
});

const songId = process.argv[2];
await step('built-in song, perfect player -> S', async () => {
  await page.goto(BASE);
  await page.locator('#nav [data-go=library]').click();
  await page.locator('[data-tab=builtin]').click();
  const card = songId ? page.locator(`.song[data-key="b:${songId}"]`) : page.locator('.song').first();
  await card.click();
  await page.locator('[data-d=hard]').waitFor({ timeout: 30000 });
  await page.locator('[data-d=hard]').click();
  await page.waitForFunction(() => window.__ibhero, null, { timeout: 15000 });
  const dur = await page.evaluate(() => {
    const H = window.__ibhero;
    const notes = H.notes, keys = H.keys;
    let i = 0;
    const ups = [];
    const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code.slice(3).toLowerCase(), bubbles: true }));
    const tick = () => {
      const t = H.songTime();
      while (i < notes.length && t >= notes[i].t - 0.004) {
        const n = notes[i++];
        send('keydown', keys[n.lane]);
        ups.push({ at: n.t + Math.max(n.dur, 0.04), code: keys[n.lane] });
      }
      for (let k = ups.length - 1; k >= 0; k--) if (t >= ups[k].at) { send('keyup', ups[k].code); ups.splice(k, 1); }
    };
    window.__inj = setInterval(tick, 1);
    return notes.length ? notes[notes.length - 1].t : 0;
  });
  // gems must actually be drawn on the highway (catches culling / rendering bugs)
  await page.waitForFunction(() => window.__ibhero.songTime() > 1.5, null, { timeout: 15000 });
  let maxDrawn = 0;
  for (let k = 0; k < 20; k++) { maxDrawn = Math.max(maxDrawn, await page.evaluate(() => window.__ibhero.drawn())); await page.waitForTimeout(500); }
  console.log(`   gems on screen (max): ${maxDrawn}`);
  if (maxDrawn < 3) throw new Error('notes are not drawn');
  await page.screenshot({ path: `${SHOTS}/game.png` });
  await page.locator('.results').waitFor({ timeout: (dur + 60) * 1000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/results.png` });
  const grade = (await page.locator('.grade-ring .ring-in b').textContent())?.trim();
  const hits = await page.locator('.stat b').nth(2).textContent();
  console.log(`   grade ${grade}, hits ${hits}`);
  if (grade !== 'S') throw new Error('grade ' + grade);
});

const bad = errors.filter((e) => !/favicon|net::ERR|Failed to load resource|ccmixter/i.test(e));
if (bad.length) { console.log('page errors:\n  ' + bad.slice(0, 10).join('\n  ')); failed++; }
await b.close();
await new Promise((r) => server.httpServer.close(r));
console.log(failed ? `${failed} FAILED` : 'ALL E2E PASSED');
process.exit(failed ? 1 : 0);
