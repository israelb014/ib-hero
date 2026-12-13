// Pure DSP helpers for the chart generator (no DOM, no allocations in hot loops).

interface FftTables { rev: Uint32Array; cos: Float32Array; sin: Float32Array }
const tableCache = new Map<number, FftTables>();

function fftTables(n: number): FftTables {
  let t = tableCache.get(n);
  if (t) return t;
  const bits = Math.round(Math.log2(n));
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const half = n >> 1;
  const cos = new Float32Array(half);
  const sin = new Float32Array(half);
  for (let k = 0; k < half; k++) {
    cos[k] = Math.cos((2 * Math.PI * k) / n);
    sin[k] = Math.sin((2 * Math.PI * k) / n);
  }
  t = { rev, cos, sin };
  tableCache.set(n, t);
  return t;
}

export function isPow2(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0;
}

export function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/** In-place iterative radix-2 complex FFT (forward, e^{-i}). Length must be a power of two. */
export function fft(re: Float32Array | Float64Array, im: Float32Array | Float64Array): void {
  const n = re.length;
  if (!isPow2(n) || im.length !== n) throw new Error('fft: length must be a power of two');
  const { rev, cos, sin } = fftTables(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (j > i) {
      let tmp = re[i]; re[i] = re[j]; re[j] = tmp;
      tmp = im[i]; im[i] = im[j]; im[j] = tmp;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const a = i + j;
        const b = a + half;
        const c = cos[k];
        const s = sin[k];
        const tr = re[b] * c + im[b] * s;
        const ti = im[b] * c - re[b] * s;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

/** Periodic Hann window of length n. */
export function hann(n: number): Float32Array {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  return w;
}

/** Number of centered STFT frames (frame t is centered on sample t*hop). */
export function stftFrameCount(len: number, hop: number): number {
  return Math.floor(len / hop) + 1;
}

/**
 * Streaming STFT magnitudes. Frames are centered (zero padded at both ends), Hann windowed.
 * Two real frames are packed into one complex FFT. `cb` receives the frame index, the
 * magnitude spectrum (winSize/2+1 bins, reused buffer) and the raw (unwindowed) frame samples.
 */
export function stftFrames(
  samples: Float32Array,
  winSize: number,
  hop: number,
  cb: (frame: number, mag: Float32Array, raw: Float32Array) => void,
): number {
  const n = winSize;
  const half = n >> 1;
  const nBins = half + 1;
  const nFrames = stftFrameCount(samples.length, hop);
  const w = hann(n);
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  const raw1 = new Float32Array(n);
  const raw2 = new Float32Array(n);
  const mag1 = new Float32Array(nBins);
  const mag2 = new Float32Array(nBins);
  const len = samples.length;
  const fill = (t: number, raw: Float32Array) => {
    const start = t * hop - half;
    if (start >= 0 && start + n <= len) raw.set(samples.subarray(start, start + n));
    else for (let i = 0; i < n; i++) { const s = start + i; raw[i] = s >= 0 && s < len ? samples[s] : 0; }
  };
  for (let t = 0; t < nFrames; t += 2) {
    const has2 = t + 1 < nFrames;
    fill(t, raw1);
    if (has2) fill(t + 1, raw2); else raw2.fill(0);
    for (let i = 0; i < n; i++) { re[i] = raw1[i] * w[i]; im[i] = raw2[i] * w[i]; }
    fft(re, im);
    // unpack: X1[k] = (Z[k] + conj Z[N-k]) / 2, X2[k] = (Z[k] - conj Z[N-k]) / 2i
    for (let k = 0; k < nBins; k++) {
      const nk = (n - k) & (n - 1);
      const zr = re[k], zi = im[k], cr = re[nk], ci = -im[nk];
      const x1r = 0.5 * (zr + cr), x1i = 0.5 * (zi + ci);
      const dr = zr - cr, di = zi - ci; // (dr + i di) / 2i = (di - i dr) / 2
      const x2r = 0.5 * di, x2i = -0.5 * dr;
      mag1[k] = Math.sqrt(x1r * x1r + x1i * x1i);
      mag2[k] = Math.sqrt(x2r * x2r + x2i * x2i);
    }
    cb(t, mag1, raw1);
    if (has2) cb(t + 1, mag2, raw2);
  }
  return nFrames;
}

/** Full STFT magnitude matrix (row-major, nFrames x nBins). Convenience wrapper for small inputs. */
export function stftMag(samples: Float32Array, winSize: number, hop: number): { mags: Float32Array; nFrames: number; nBins: number } {
  const nBins = (winSize >> 1) + 1;
  const nFrames = stftFrameCount(samples.length, hop);
  const mags = new Float32Array(nFrames * nBins);
  stftFrames(samples, winSize, hop, (t, mag) => mags.set(mag, t * nBins));
  return { mags, nFrames, nBins };
}

/** Median filter with an odd window `k`, window truncated at the edges. */
export function medianFilter(x: ArrayLike<number>, k: number): Float32Array {
  const n = x.length;
  const out = new Float32Array(n);
  const h = Math.max(0, Math.floor(k / 2));
  const buf = new Float32Array(2 * h + 1);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - h);
    const b = Math.min(n - 1, i + h);
    const m = b - a + 1;
    const view = buf.subarray(0, m);
    for (let j = 0; j < m; j++) view[j] = x[a + j];
    view.sort();
    out[i] = m & 1 ? view[m >> 1] : 0.5 * (view[(m >> 1) - 1] + view[m >> 1]);
  }
  return out;
}

/** Value at quantile q (0..1) of the data (copy-sorted). */
export function quantile(x: ArrayLike<number>, q: number): number {
  const n = x.length;
  if (!n) return 0;
  const a = Float64Array.from(x as ArrayLike<number>);
  a.sort();
  const pos = Math.min(n - 1, Math.max(0, q * (n - 1)));
  const lo = Math.floor(pos);
  const hi = Math.min(n - 1, lo + 1);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}
