// Gets a playable (audio buffer + chart) pair for any song, with caching.
import { CHART_VERSION, type Chart } from '../chart/types';
import { decodeAudio } from '../game/audio';
import { fetchBinary } from '../platform/platform';
import type { SongRef } from '../sources/types';
import { getAudio, getChart, putAudio, putChart } from './cache';

export type Step = 1 | 2 | 3;
export type StepCb = (step: Step, frac: number) => void;

export interface Loaded { ref: SongRef; buffer: AudioBuffer; chart: Chart }

const base = import.meta.env.BASE_URL;
const FILE_AUDIO_CACHE_MAX = 25 * 1024 * 1024;

/** In-memory files picked this session (key -> bytes), for files too big to cache. */
export const sessionFiles = new Map<string, ArrayBuffer>();

export async function loadAudioBytes(ref: SongRef, onStep: StepCb, signal?: AbortSignal): Promise<ArrayBuffer> {
  if (ref.source === 'builtin') {
    const r = await fetch(base + ref.audioUrl!, { signal });
    if (!r.ok) throw new Error('missing built-in audio');
    onStep(1, 1);
    return r.arrayBuffer();
  }
  if (ref.source === 'file') {
    const mem = sessionFiles.get(ref.key);
    if (mem) return mem;
    const c = await getAudio(ref.key);
    if (c) return c;
    throw new Error('need-file');
  }
  const cached = await getAudio(ref.key);
  if (cached) { onStep(1, 1); return cached; }
  const buf = await fetchBinary(ref.audioUrl!, (f) => onStep(1, f), signal);
  await putAudio(ref.key, buf).catch(() => undefined);
  return buf;
}

export async function cacheFileAudio(key: string, buf: ArrayBuffer): Promise<boolean> {
  sessionFiles.set(key, buf);
  if (buf.byteLength > FILE_AUDIO_CACHE_MAX) return false;
  await putAudio(key, buf).catch(() => undefined);
  return true;
}

export async function cachedChart(ref: SongRef): Promise<Chart | undefined> {
  if (ref.source === 'builtin') return undefined;
  const c = await getChart(ref.key);
  return c && c.version === CHART_VERSION ? c : undefined;
}

let worker: Worker | null = null;
function analysisWorker(): Worker {
  worker ??= new Worker(new URL('../chart/worker.ts', import.meta.url), { type: 'module' });
  return worker;
}

/** Mix to mono and resample to 22050 Hz with an OfflineAudioContext (fast, native). */
export async function toMono22k(b: AudioBuffer): Promise<Float32Array> {
  const rate = 22050;
  const len = Math.ceil(b.duration * rate);
  const off = new OfflineAudioContext(1, len, rate);
  const s = off.createBufferSource();
  s.buffer = b;
  s.connect(off.destination);
  s.start();
  const r = await off.startRendering();
  return r.getChannelData(0);
}

export async function analyze(buffer: AudioBuffer, seedKey: string, onStep: StepCb): Promise<Chart> {
  onStep(2, 0);
  const mono = await toMono22k(buffer);
  const { hashSamples } = await import('../chart/hash');
  const seed = hashSamples(mono) >>> 0; // same audio -> same chart, wherever it came from
  void seedKey;
  const w = analysisWorker();
  return new Promise<Chart>((res, rej) => {
    w.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === 'progress') onStep(m.step, m.p);
      else if (m.type === 'done') res(m.chart as Chart);
      else if (m.type === 'error') rej(new Error(m.message));
    };
    w.onerror = (e) => rej(new Error(e.message || 'worker failed'));
    w.postMessage({ type: 'analyze', samples: mono, sampleRate: 22050, seed }, [mono.buffer]);
  });
}

export async function loadSong(ref: SongRef, onStep: StepCb, signal?: AbortSignal): Promise<Loaded> {
  onStep(1, 0);
  if (ref.source === 'builtin') {
    const [bytes, chart] = await Promise.all([
      loadAudioBytes(ref, onStep, signal),
      fetch(base + (ref as SongRef & { chartUrl: string }).chartUrl).then((r) => r.json() as Promise<Chart>),
    ]);
    const buffer = await decodeAudio(bytes);
    onStep(2, 1); onStep(3, 1);
    return { ref, buffer, chart };
  }
  const bytes = await loadAudioBytes(ref, onStep, signal);
  onStep(1, 1);
  const buffer = await decodeAudio(bytes);
  let chart = await cachedChart(ref);
  if (!chart) {
    chart = await analyze(buffer, ref.key, onStep);
    await putChart(ref.key, chart).catch(() => undefined);
  } else { onStep(2, 1); onStep(3, 1); }
  return { ref, buffer, chart };
}
