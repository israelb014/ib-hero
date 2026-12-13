#!/usr/bin/env node
// Builds the built-in songs: charts (public/songs/<id>.chart.json) and audio (public/songs/<id>.ogg).
//
//   node scripts/render-songs.mjs                 charts + audio for every song
//   node scripts/render-songs.mjs --charts-only   charts only (no audio render)
//   node scripts/render-songs.mjs asphalt ...     only these song ids
//   node scripts/render-songs.mjs --stems <id>    print per-part levels (mix balance check)
//
// The audio render is CPU heavy: run it through ~/work/_tools/heavy.sh.
// Audio: Vite dev server serves scripts/render/index.html, Chrome (playwright-core) renders each
// song with Tone.Offline at 44.1 kHz, the PCM comes back as base64 chunks, ffmpeg encodes Opus.
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/songs');
const FFMPEG = process.env.FFMPEG || path.join(os.homedir(), 'work/_tools/ffmpeg/ffmpeg');
const args = process.argv.slice(2);
const chartsOnly = args.includes('--charts-only');
const stems = args.includes('--stems');
const secIdx = args.indexOf('--seconds');
const seconds = secIdx >= 0 ? Number(args[secIdx + 1]) : undefined;
const ids = args.filter((a, i) => !a.startsWith('--') && !(secIdx >= 0 && i === secIdx + 1));

fs.mkdirSync(OUT, { recursive: true });
const server = await createServer({
  root: ROOT, configFile: false, logLevel: 'warn', clearScreen: false,
  server: { host: '127.0.0.1', port: 5291, strictPort: false },
  optimizeDeps: { include: ['tone'], entries: ['scripts/render/index.html'] },
});

try {
  const { ALL_SONGS } = await server.ssrLoadModule('/src/songs/all.ts');
  const { buildChart } = await server.ssrLoadModule('/src/songs/charts.ts');
  const { validateChart } = await server.ssrLoadModule('/src/chart/validate.ts');
  const { songTiming } = await server.ssrLoadModule('/src/songs/types.ts');
  const songs = ids.length ? ALL_SONGS.filter((s) => ids.includes(s.id)) : ALL_SONGS;
  if (!songs.length) throw new Error(`unknown song ids: ${ids.join(', ')}`);

  // ---------- charts ----------
  if (!stems) for (const song of songs) {
    const chart = buildChart(song);
    const errs = validateChart(chart);
    if (errs.length) throw new Error(`${song.id}: chart invalid:\n  ${errs.slice(0, 20).join('\n  ')}`);
    const n = Object.fromEntries(Object.entries(chart.charts).map(([d, c]) => [d, c.notes.length]));
    if (!(n.easy < n.medium && n.medium < n.hard && n.hard <= n.champion)) throw new Error(`${song.id}: note counts not increasing ${JSON.stringify(n)}`);
    fs.writeFileSync(path.join(OUT, `${song.id}.chart.json`), JSON.stringify(chart));
    console.log(`chart ${song.id}: bpm ${chart.bpm} dur ${chart.duration.toFixed(3)}s notes ${JSON.stringify(n)}`);
  }

  if (!chartsOnly) {
    await server.listen();
    const url = server.resolvedUrls.local[0].replace(/\/$/, '');
    const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
    try {
      const page = await browser.newPage();
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`  [page ${m.type()}] ${m.text()}`); });
      page.on('pageerror', (e) => console.log(`  [page error] ${e.message}`));
      await page.goto(`${url}/scripts/render/index.html`);
      await page.waitForFunction(() => window.renderReady === true, null, { timeout: 120000 });

      if (stems) {
        for (const song of songs) for (const part of ['drums', 'bass', 'guitar', 'lead']) {
          const r = await page.evaluate(([id, p, sec]) => window.renderSongPcm(id, [p], sec), [song.id, part, seconds]);
          console.log(`stem ${song.id} ${part}: raw RMS ${r.inputRmsDb.toFixed(1)} dBFS, ${(r.renderMs / 1000).toFixed(1)} s`);
        }
      } else {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ibhero-songs-'));
        const report = [];
        for (const song of songs) {
          const tm = songTiming(song);
          const r = await page.evaluate((id) => window.renderSongPcm(id), song.id);
          const parts = [];
          for (let i = 0; i < r.chunks; i++) parts.push(Buffer.from(await page.evaluate((k) => window.getPcmChunk(k), i), 'base64'));
          const data = Buffer.concat(parts);
          if (data.length !== tm.samples * 4) throw new Error(`${song.id}: got ${data.length} bytes, want ${tm.samples * 4}`);
          const wav = path.join(tmp, `${song.id}.wav`);
          fs.writeFileSync(wav, Buffer.concat([wavHeader(data.length), data]));
          const ogg = path.join(OUT, `${song.id}.ogg`);
          run(FFMPEG, ['-y', '-v', 'error', '-i', wav, '-c:a', 'libopus', '-b:a', '112k', '-vbr', 'on', '-compression_level', '10', '-application', 'audio', ogg]);
          const v = check(song, tm, wav, ogg);
          const size = fs.statSync(ogg).size;
          report.push({ id: song.id, renderS: +(r.renderMs / 1000).toFixed(1), mastered: `peak ${r.peakDb.toFixed(2)} / rms ${r.rmsDb.toFixed(2)} dBFS (limiter max ${r.maxReductionDb.toFixed(1)} dB)`, ...v, sizeMB: +(size / 1048576).toFixed(2) });
          console.log(`audio ${song.id}: ${JSON.stringify(report[report.length - 1])}`);
          if (size > 3.2 * 1048576) throw new Error(`${song.id}: ogg too big`);
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}

function run(cmd, a, opts = {}) {
  const r = spawnSync(cmd, a, { maxBuffer: 1 << 30, ...opts });
  if (r.status !== 0) throw new Error(`${cmd} failed: ${r.stderr?.toString()}`);
  return r;
}

function wavHeader(bytes) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + bytes, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(44100, 24); h.writeUInt32LE(44100 * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(bytes, 40);
  return h;
}

function decodeMono(file) {
  const r = run(FFMPEG, ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', '44100', '-']);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
}

/** First sample above `thr` in the 150 ms before / 100 ms after the expected time (the count-in has decayed by then). */
function onset(x, expected, thr = 0.05) {
  const a = Math.max(0, Math.round((expected - 0.15) * 44100)), b = Math.round((expected + 0.1) * 44100);
  for (let i = a; i < b; i++) if (Math.abs(x[i]) > thr) return i / 44100;
  return NaN;
}

/** Codec lag (samples) of `y` against `x` by cross-correlation over a window around the first beat. */
function lag(x, y, center) {
  const c = Math.round(center * 44100), N = 44100 * 2;
  let best = 0, bestV = -Infinity;
  for (let k = -400; k <= 400; k++) {
    let s = 0;
    for (let i = c; i < c + N; i++) s += x[i] * y[i + k];
    if (s > bestV) { bestV = s; best = k; }
  }
  return best;
}

function check(song, tm, wav, ogg) {
  const x = decodeMono(wav), y = decodeMono(ogg);
  const firstKick = song.drums.find((h) => h.k === 'kick');
  const expected = tm.t0 + firstKick.b * tm.spb;
  const wavOn = onset(x, expected), oggOn = onset(y, expected);
  const vd = run(FFMPEG, ['-hide_banner', '-i', ogg, '-af', 'volumedetect', '-f', 'null', '-']).stderr.toString();
  const mean = /mean_volume: (-?[\d.]+) dB/.exec(vd)?.[1], max = /max_volume: (-?[\d.]+) dB/.exec(vd)?.[1];
  const st = run(FFMPEG, ['-hide_banner', '-i', ogg, '-af', 'aformat=sample_fmts=flt,astats=measure_overall=Peak_level:measure_perchannel=none', '-f', 'null', '-']).stderr.toString();
  const fpeakDb = Number(/Peak level dB: (-?[\d.]+)/.exec(st)?.[1]);
  return {
    expectedKick: +expected.toFixed(4),
    wavOnsetMs: +((wavOn - expected) * 1000).toFixed(2),
    oggOnsetMs: +((oggOn - expected) * 1000).toFixed(2),
    codecLagSamples: lag(x, y, expected - 0.05),
    oggDuration: +(y.length / 44100).toFixed(4),
    chartDuration: +tm.duration.toFixed(4),
    oggMaxDb: Number(max), oggMeanDb: Number(mean), oggFloatPeakDb: +fpeakDb.toFixed(2),
  };
}
