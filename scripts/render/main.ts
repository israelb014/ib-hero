// Render page for scripts/render-songs.mjs: renders one song offline and hands back 16-bit PCM chunks.
import { ALL_SONGS } from '../../src/songs/all';
import { renderSong, type RenderOptions } from '../../src/songs/synth';
import { masterPcm } from '../../src/songs/master';
import { SAMPLE_RATE, songTiming } from '../../src/songs/types';

const CHUNK = 3 * 1024 * 1024;
let pcm = new Uint8Array(0);

function toB64(u8: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}

const w = window as unknown as Record<string, unknown>;
w.renderSongPcm = async (id: string, only?: RenderOptions['only'], seconds?: number) => {
  const song = ALL_SONGS.find((s) => s.id === id);
  if (!song) throw new Error(`no song ${id}`);
  const tm = songTiming(song);
  const t0 = performance.now();
  const ab = await renderSong(song, { only, seconds });
  if (seconds) { // debug / stem probe: raw level only
    let acc = 0;
    for (let c = 0; c < ab.numberOfChannels; c++) for (const x of ab.getChannelData(c)) acc += x * x;
    return { renderMs: performance.now() - t0, inputRmsDb: 10 * Math.log10(acc / (ab.length * ab.numberOfChannels) + 1e-12) };
  }
  const renderMs = performance.now() - t0;
  // exact length
  const L = new Float32Array(tm.samples), R = new Float32Array(tm.samples);
  L.set(ab.getChannelData(0).subarray(0, tm.samples));
  R.set(ab.getChannelData(ab.numberOfChannels > 1 ? 1 : 0).subarray(0, tm.samples));
  const stats = masterPcm(L, R, { sampleRate: SAMPLE_RATE, fadeStart: tm.musicEnd + 0.2, fadeEnd: tm.duration - 0.05, targetRmsDb: only ? -20 : -12.5, ceilingDb: -2.5 });
  const i16 = new Int16Array(tm.samples * 2);
  for (let i = 0; i < tm.samples; i++) {
    i16[2 * i] = Math.max(-32767, Math.min(32767, Math.round(L[i] * 32767)));
    i16[2 * i + 1] = Math.max(-32767, Math.min(32767, Math.round(R[i] * 32767)));
  }
  pcm = new Uint8Array(i16.buffer);
  return { samples: tm.samples, renderedSamples: ab.length, chunks: Math.ceil(pcm.length / CHUNK), renderMs, ...stats };
};
w.getPcmChunk = (i: number) => toB64(pcm.subarray(i * CHUNK, (i + 1) * CHUNK));
w.renderReady = true;
document.getElementById('log')!.textContent = 'ready';
