// Build-time check: can the web build (origin israelb014.github.io) fetch each source's API + audio directly?
// Writes src/generated/cors.json, read by platform.sourceAvailable().
import { writeFileSync } from 'node:fs';
import { launch } from './browser.mjs';

const ORIGIN = 'https://israelb014.github.io/ib-hero/__cors-check';
const b = await launch();
const page = await b.newPage();
await page.route(ORIGIN, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>cors</title>' }));
await page.goto(ORIGIN);

async function can(url) {
  return page.evaluate(async (u) => {
    try { const r = await fetch(u, { headers: { Range: 'bytes=0-2047' } }); await r.arrayBuffer(); return r.ok; } catch { return false; }
  }, url);
}

async function archive() {
  const q = 'https://archive.org/advancedsearch.php?q=collection%3Anetlabels+AND+mediatype%3Aaudio+AND+subject%3Arock&fl[]=identifier&rows=5&output=json';
  if (!(await can(q))) return false;
  const ids = await page.evaluate(async (u) => (await (await fetch(u)).json()).response.docs.map((d) => d.identifier), q);
  for (const id of ids) {
    const meta = await page.evaluate(async (i) => { try { return await (await fetch(`https://archive.org/metadata/${i}`)).json(); } catch { return null; } }, id);
    const f = meta?.files?.find((x) => /\.mp3$/i.test(x.name));
    if (f) return can(`https://archive.org/download/${id}/${encodeURIComponent(f.name)}`);
  }
  return false;
}

async function ccmixter() {
  const q = 'https://ccmixter.org/api/query?f=json&tags=rock&limit=3';
  if (!(await can(q))) return false;
  const url = await page.evaluate(async (u) => { const j = await (await fetch(u)).json(); return j[0]?.files?.find((f) => /\.mp3$/i.test(f.download_url))?.download_url; }, q);
  return url ? can(url) : false;
}

const result = { archive: await archive().catch(() => false), ccmixter: await ccmixter().catch(() => false), checkedAt: new Date().toISOString().slice(0, 10) };
await b.close();
writeFileSync(new URL('../src/generated/cors.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log('CORS on web:', result);
