// Audio analysis for the chart generator: STFT, spectral-flux onsets (total + 3 bands),
// tempo (autocorrelation + log-gaussian prior), DP beat tracking (Ellis 2007), chroma,
// spectral centroid and RMS per frame.
import { fft, medianFilter, nextPow2, quantile, stftFrameCount, stftFrames } from './dsp';

export type Band = 'low' | 'mid' | 'high';
export const BANDS: Band[] = ['low', 'mid', 'high'];

export interface OnsetPeak {
  t: number;        // seconds
  frame: number;    // analysis frame index
  strength: number; // normalized band flux at the peak (~1 = strong)
}

export interface Analysis {
  sampleRate: number;
  hop: number;
  winSize: number;
  fps: number;            // frames per second
  nFrames: number;
  duration: number;       // seconds
  /** onset envelopes (normalized so the 95th percentile is ~1) */
  env: Float32Array;
  bandEnv: Record<Band, Float32Array>;
  tempo: number;          // BPM, 80..180
  beats: number[];        // beat times (s)
  onsets: Record<Band | 'all', OnsetPeak[]>;
  chroma: Float32Array;   // nFrames * 12, linear magnitude per pitch class
  centroid: Float32Array; // Hz
  rms: Float32Array;
}

/** Seconds of the onset response relative to frame centre (measured on synthetic clicks). */
const ONSET_LATENCY = 0;

export function frameTime(a: { hop: number; sampleRate: number }, f: number): number {
  return (f * a.hop) / a.sampleRate + ONSET_LATENCY;
}

function nearestPow2(x: number): number {
  const p = Math.round(Math.log2(Math.max(16, x)));
  return 1 << p;
}

function normalizeEnv(x: Float32Array): void {
  // sparse bands (e.g. only kicks in the low band) have a near-zero 95th percentile:
  // fall back to a fraction of the top peaks so strengths stay comparable across bands
  const m = Math.max(quantile(x, 0.95), 0.3 * quantile(x, 0.995), 1e-6);
  for (let i = 0; i < x.length; i++) x[i] /= m;
}

export function analyzeAudio(
  samples: Float32Array,
  sampleRate: number,
  onProgress?: (step: 2 | 3, frac: number) => void,
): Analysis {
  const scale = sampleRate / 22050;
  const winSize = nearestPow2(1024 * scale);
  const hop = Math.max(1, Math.round(256 * scale));
  const fps = sampleRate / hop;
  const nBins = winSize / 2 + 1;
  const nFrames = stftFrameCount(samples.length, hop);
  const binHz = sampleRate / winSize;
  const maxHz = Math.min(sampleRate / 2, 11025);

  // bin classification
  const bandOf = new Int8Array(nBins).fill(-1);
  const pcOf = new Int8Array(nBins).fill(-1);
  for (let k = 1; k < nBins; k++) {
    const f = k * binHz;
    if (f > maxHz) break;
    bandOf[k] = f < 200 ? 0 : f < 2000 ? 1 : 2;
    if (f >= 80 && f <= 5000) {
      const midi = 69 + 12 * Math.log2(f / 440);
      pcOf[k] = ((Math.round(midi) % 12) + 12) % 12;
    }
  }

  const env = new Float32Array(nFrames);
  const low = new Float32Array(nFrames);
  const mid = new Float32Array(nFrames);
  const high = new Float32Array(nFrames);
  const chroma = new Float32Array(nFrames * 12);
  const centroid = new Float32Array(nFrames);
  const rms = new Float32Array(nFrames);

  const magNorm = 4 / winSize; // full-scale sine -> ~1
  const gamma = 100;
  let prevMax = new Float32Array(nBins);
  let curMax = new Float32Array(nBins);
  const logMag = new Float32Array(nBins);
  const reportEvery = Math.max(1, Math.floor(nFrames / 40));

  stftFrames(samples, winSize, hop, (t, mag, raw) => {
    let ss = 0;
    for (let i = 0; i < raw.length; i++) ss += raw[i] * raw[i];
    rms[t] = Math.sqrt(ss / raw.length);
    let cNum = 0, cDen = 0;
    const cb = t * 12;
    for (let k = 0; k < nBins; k++) {
      const m = mag[k] * magNorm;
      logMag[k] = Math.log1p(gamma * m);
      if (bandOf[k] >= 0) { cNum += k * binHz * m; cDen += m; }
      const pc = pcOf[k];
      if (pc >= 0) chroma[cb + pc] += m;
    }
    centroid[t] = cDen > 1e-9 ? cNum / cDen : 0;
    // superflux-style: compare against max-filtered (over frequency) previous frame
    let fl = 0, fm = 0, fh = 0;
    for (let k = 0; k < nBins; k++) {
      const a = k > 0 ? logMag[k - 1] : logMag[k];
      const b = k < nBins - 1 ? logMag[k + 1] : logMag[k];
      let mx = logMag[k];
      if (a > mx) mx = a;
      if (b > mx) mx = b;
      curMax[k] = mx;
      const band = bandOf[k];
      if (t > 0 && band >= 0) {
        const d = logMag[k] - prevMax[k];
        if (d > 0) { if (band === 0) fl += d; else if (band === 1) fm += d; else fh += d; }
      }
    }
    low[t] = fl; mid[t] = fm; high[t] = fh;
    env[t] = fl + fm + fh;
    const tmp = prevMax; prevMax = curMax; curMax = tmp;
    if (onProgress && t % reportEvery === 0) onProgress(2, 0.8 * (t / nFrames));
  });

  normalizeEnv(env);
  normalizeEnv(low);
  normalizeEnv(mid);
  normalizeEnv(high);

  onProgress?.(2, 0.82);
  const tempo = estimateTempo(env, fps);
  onProgress?.(2, 0.9);
  const beatFrames = trackBeats(env, fps, tempo);
  const beats = beatFrames.map((f) => frameTime({ hop, sampleRate }, f));
  onProgress?.(2, 0.97);

  const ft = (f: number) => frameTime({ hop, sampleRate }, f);
  const onsets = {
    low: pickPeaks(low, fps, ft),
    mid: pickPeaks(mid, fps, ft),
    high: pickPeaks(high, fps, ft),
    all: pickPeaks(env, fps, ft),
  };
  onProgress?.(2, 1);

  return {
    sampleRate, hop, winSize, fps, nFrames,
    duration: samples.length / sampleRate,
    env, bandEnv: { low, mid, high },
    tempo, beats, onsets, chroma, centroid, rms,
  };
}

// ---------------------------------------------------------------- tempo

/** Unbiased autocorrelation of x (mean removed) via FFT, lags 0..maxLag, normalized to ac[0] = 1. */
function autocorr(x: Float32Array, maxLag: number): Float64Array {
  const n = x.length;
  const size = nextPow2(2 * n);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  let mean = 0;
  for (let i = 0; i < n; i++) mean += x[i];
  mean /= Math.max(1, n);
  for (let i = 0; i < n; i++) re[i] = x[i] - mean;
  fft(re, im);
  for (let k = 0; k < size; k++) { re[k] = re[k] * re[k] + im[k] * im[k]; im[k] = 0; }
  // inverse via conjugate trick (input is real & symmetric -> forward fft works up to scale)
  fft(re, im);
  const L = Math.min(maxLag, n - 1);
  const ac = new Float64Array(L + 1);
  for (let l = 0; l <= L; l++) ac[l] = re[l] / (n - l);
  const a0 = ac[0] || 1;
  for (let l = 0; l <= L; l++) ac[l] /= a0;
  return ac;
}

function interp(ac: Float64Array, lag: number): number {
  if (lag < 0 || lag >= ac.length - 1) return 0;
  const i = Math.floor(lag);
  const f = lag - i;
  return ac[i] * (1 - f) + ac[i + 1] * f;
}

/** Comb score: autocorrelation summed at multiples of the beat lag. */
function combScore(ac: Float64Array, lag: number): number {
  let s = 0;
  for (let k = 1; k <= 4; k++) s += interp(ac, k * lag);
  return s;
}

export function estimateTempo(env: Float32Array, fps: number): number {
  // detrend: subtract ~1 s moving average, half-wave rectify
  const n = env.length;
  if (n < fps * 2) return 120;
  const x = new Float32Array(n);
  const w = Math.max(1, Math.round(fps * 0.5));
  let acc = 0;
  const cs = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { acc += env[i]; cs[i + 1] = acc; }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - w), b = Math.min(n, i + w + 1);
    const m = (cs[b] - cs[a]) / (b - a);
    x[i] = Math.max(0, env[i] - m);
  }
  const maxLag = Math.ceil((fps * 60) / 40) * 4 + 2;
  const ac = autocorr(x, maxLag);

  let best = 120, bestS = -Infinity;
  for (let bpm = 40; bpm <= 240; bpm += 0.25) {
    const lag = (fps * 60) / bpm;
    const z = Math.log2(bpm / 120);
    const s = combScore(ac, lag) * Math.exp(-0.5 * z * z);
    if (s > bestS) { bestS = s; best = bpm; }
  }
  while (best > 180) best /= 2;
  while (best < 80) best *= 2;
  // fine refinement without prior
  let fine = best, fineS = -Infinity;
  for (let bpm = best * 0.97; bpm <= best * 1.03; bpm += 0.01) {
    const s = combScore(ac, (fps * 60) / bpm);
    if (s > fineS) { fineS = s; fine = bpm; }
  }
  return fine;
}

// ---------------------------------------------------------------- beats

/** Dynamic-programming beat tracker (Ellis 2007). Returns beat frame indices. */
export function trackBeats(env: Float32Array, fps: number, bpm: number, tightness = 100): number[] {
  const n = env.length;
  const period = (fps * 60) / bpm;
  if (n < period * 2) return [];
  // local score: onset envelope / std, smoothed with a gaussian of width period/32
  let mean = 0;
  for (let i = 0; i < n; i++) mean += env[i];
  mean /= n;
  let v = 0;
  for (let i = 0; i < n; i++) v += (env[i] - mean) ** 2;
  const sd = Math.sqrt(v / n) || 1;
  const half = Math.ceil(period);
  const win = new Float64Array(2 * half + 1);
  for (let i = -half; i <= half; i++) win[i + half] = Math.exp(-0.5 * ((i * 32) / period) ** 2);
  const ls = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const a = Math.max(0, i - half), b = Math.min(n - 1, i + half);
    for (let j = a; j <= b; j++) {
      const wv = win[j - i + half];
      if (wv > 1e-4) s += wv * env[j];
    }
    ls[i] = s / sd;
  }

  const cum = new Float64Array(n);
  const back = new Int32Array(n).fill(-1);
  const lo = Math.round(2 * period);
  const hi = Math.max(1, Math.round(period / 2));
  // precompute penalties per offset
  const pen = new Float64Array(lo + 1);
  for (let d = hi; d <= lo; d++) pen[d] = -tightness * Math.log(d / period) ** 2;
  for (let i = 0; i < n; i++) {
    let best = -Infinity, arg = -1;
    for (let d = hi; d <= lo; d++) {
      const p = i - d;
      if (p < 0) break;
      const s = cum[p] + pen[d];
      if (s > best) { best = s; arg = p; }
    }
    cum[i] = ls[i] + (arg >= 0 ? best : 0);
    back[i] = arg;
  }
  // last beat: last local maximum of cum above half the median of local maxima
  const maxima: number[] = [];
  for (let i = 1; i < n - 1; i++) if (cum[i] > cum[i - 1] && cum[i] >= cum[i + 1]) maxima.push(cum[i]);
  const med = maxima.length ? quantile(maxima, 0.5) : 0;
  let last = n - 1;
  for (let i = n - 2; i > 0; i--) {
    if (cum[i] > cum[i - 1] && cum[i] >= cum[i + 1] && cum[i] > 0.5 * med) { last = i; break; }
  }
  const beats: number[] = [];
  for (let i = last; i >= 0; i = back[i]) {
    beats.push(i);
    if (back[i] < 0) break;
  }
  beats.reverse();
  // trim weak beats at both ends (silence / fade)
  if (beats.length > 2) {
    let ss = 0;
    for (const b of beats) ss += ls[b] * ls[b];
    const thr = 0.5 * Math.sqrt(ss / beats.length);
    let a = 0, b = beats.length - 1;
    while (a < b && ls[beats[a]] < thr) a++;
    while (b > a && ls[beats[b]] < thr) b--;
    return beats.slice(a, b + 1);
  }
  return beats;
}

// ---------------------------------------------------------------- onsets

/** Peak picking: local max, above local median + mean-based delta, min spacing. */
export function pickPeaks(env: Float32Array, fps: number, ft: (f: number) => number, deltaK = 0.4): OnsetPeak[] {
  const n = env.length;
  if (!n) return [];
  const medWin = 2 * Math.round(0.25 * fps) + 1;
  const med = medianFilter(env, medWin);
  let mean = 0;
  for (let i = 0; i < n; i++) mean += env[i];
  mean /= n;
  const delta = deltaK * mean;
  const lm = Math.max(1, Math.round(0.03 * fps));
  const minSp = Math.max(1, Math.round(0.05 * fps));
  const out: OnsetPeak[] = [];
  for (let i = 0; i < n; i++) {
    const v = env[i];
    if (v <= med[i] + delta || v < 0.05) continue;
    let isMax = true;
    for (let j = Math.max(0, i - lm); j <= Math.min(n - 1, i + lm); j++) {
      if (j < i ? env[j] >= v : j > i && env[j] > v) { isMax = false; break; }
    }
    if (!isMax) continue;
    const prev = out[out.length - 1];
    if (prev && i - prev.frame < minSp) {
      if (v > prev.strength) { prev.frame = i; prev.t = ft(i); prev.strength = v; }
      continue;
    }
    out.push({ t: ft(i), frame: i, strength: v });
  }
  return out;
}
