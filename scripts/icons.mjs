// Renders the IB Hero pick logo (src/ui/icons.ts logoSvg) to every icon size with Chrome (Heebo font embedded).
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const src = readFileSync(resolve(root, 'src/ui/icons.ts'), 'utf8');
const svg = /return `(<svg class="\$\{cls\}"[\s\S]*?<\/svg>)`;/.exec(src)[1].replace('${cls}', 'logo').replaceAll('${u}', '').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
const font = readFileSync(resolve(root, 'node_modules/@fontsource/heebo/files/heebo-latin-900-normal.woff2')).toString('base64');
const css = `@font-face{font-family:Heebo;font-weight:900;src:url(data:font/woff2;base64,${font}) format('woff2')}html,body{margin:0;background:transparent}`;

const b = await chromium.launch({ channel: 'chrome' });
const page = await b.newPage();
async function render(size, { bg = null, pad = 0.06, out }) {
  await page.setViewportSize({ width: size, height: size });
  const inner = Math.round(size * (1 - pad * 2));
  await page.setContent(`<style>${css}</style><div style="width:${size}px;height:${size}px;display:grid;place-items:center;${bg ? `background:${bg};` : ''}">
    <div style="width:${inner}px;height:${inner}px">${svg.replace('class="logo"', `width="${inner}" height="${inner}"`)}</div></div>`);
  await page.evaluate(() => document.fonts.ready);
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out, omitBackground: !bg, clip: { x: 0, y: 0, width: size, height: size } });
}
const BG = 'radial-gradient(circle at 50% 25%, #3a2410, #0B0A0F 70%)';
for (const s of [16, 32, 48, 72, 96, 128, 144, 180, 192, 256, 512]) await render(s, { out: resolve(root, `public/icons/icon-${s}.png`), pad: s <= 32 ? 0.02 : 0.06 });
await render(512, { out: resolve(root, 'public/icons/maskable-512.png'), bg: BG, pad: 0.2 });
await render(1024, { out: resolve(root, 'build/icon.png'), bg: null, pad: 0.04 });
await render(512, { out: resolve(root, 'build/icons/512x512.png'), pad: 0.04 });
await render(256, { out: resolve(root, 'build/icons/256x256.png'), pad: 0.04 });
writeFileSync(resolve(root, 'public/favicon.svg'), svg);
// Android launcher icons (legacy + round + adaptive foreground)
const dens = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const res = resolve(root, 'android/app/src/main/res');
if (existsSync(res)) {
  for (const [d, s] of Object.entries(dens)) {
    await render(s, { out: `${res}/mipmap-${d}/ic_launcher.png`, bg: BG, pad: 0.1 });
    await render(s, { out: `${res}/mipmap-${d}/ic_launcher_round.png`, bg: BG, pad: 0.16 });
    await render(Math.round(s * 2.25), { out: `${res}/mipmap-${d}/ic_launcher_foreground.png`, pad: 0.27 });
  }
  writeFileSync(`${res}/values/ic_launcher_background.xml`, '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#140E0A</color>\n</resources>\n');
}
// screenshot-size OG image for the download page
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<style>${css}</style><div style="width:1200px;height:630px;display:grid;place-items:center;background:radial-gradient(ellipse 60% 70% at 50% 0%, rgba(255,178,62,.35), #0B0A0F 70%)"><div style="width:420px;height:420px">${svg.replace('class="logo"', 'width="420" height="420"')}</div></div>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: resolve(root, 'public/og.png') });
await b.close();
console.log('icons done');
