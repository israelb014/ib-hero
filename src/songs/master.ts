// Offline mastering of a rendered song (pure JS, timing-neutral: the audio is never delayed).
// fade-out tail -> slow RMS compressor -> makeup to a target RMS -> look-ahead brickwall limiter.

export interface MasterOptions { sampleRate: number; fadeStart: number; fadeEnd: number; targetRmsDb?: number; ceilingDb?: number }
export interface MasterStats { peakDb: number; rmsDb: number; inputRmsDb: number; maxReductionDb: number }

const toDb = (x: number) => 20 * Math.log10(Math.max(x, 1e-12));

function rms(L: Float32Array, R: Float32Array): number {
  let s = 0;
  for (let i = 0; i < L.length; i++) s += L[i] * L[i] + R[i] * R[i];
  return Math.sqrt(s / (2 * L.length));
}

export function masterPcm(L: Float32Array, R: Float32Array, o: MasterOptions): MasterStats {
  const sr = o.sampleRate;
  const n = L.length;
  const target = o.targetRmsDb ?? -12;
  const ceiling = Math.pow(10, (o.ceilingDb ?? -1) / 20);

  // 1. fade the ring-out
  const f0 = Math.round(o.fadeStart * sr), f1 = Math.min(n, Math.round(o.fadeEnd * sr));
  for (let i = f0; i < n; i++) {
    const x = i >= f1 ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * (i - f0)) / (f1 - f0));
    L[i] *= x; R[i] *= x;
  }
  const inputRms = rms(L, R);

  // 2. gentle RMS compressor (threshold relative to the song level), stereo linked
  const thr = toDb(inputRms) + 1;
  const ratio = 2.5;
  const aEnv = Math.exp(-1 / (0.03 * sr));
  const aAtt = Math.exp(-1 / (0.012 * sr)), aRel = Math.exp(-1 / (0.18 * sr));
  let env = inputRms * inputRms, gr = 0;
  for (let i = 0; i < n; i++) {
    const p = 0.5 * (L[i] * L[i] + R[i] * R[i]);
    env = aEnv * env + (1 - aEnv) * p;
    const lvl = 10 * Math.log10(env + 1e-12);
    const want = lvl > thr ? (lvl - thr) * (1 - 1 / ratio) : 0;
    gr = want > gr ? aAtt * gr + (1 - aAtt) * want : aRel * gr + (1 - aRel) * want;
    const g = Math.pow(10, -gr / 20);
    L[i] *= g; R[i] *= g;
  }

  // 3. makeup gain to the target RMS
  const mk = Math.pow(10, target / 20) / Math.max(rms(L, R), 1e-9);
  for (let i = 0; i < n; i++) { L[i] *= mk; R[i] *= mk; }

  // 4. look-ahead limiter: gain = moving-min (forward window W) -> release smoothing -> moving average (W)
  const W = Math.max(1, Math.round(0.0025 * sr));
  const req = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    req[i] = a > ceiling ? ceiling / a : 1;
  }
  const gmin = new Float32Array(n);
  const dq = new Int32Array(n);
  let h = 0, tl = 0;
  for (let i = n - 1; i >= 0; i--) { // gmin[i] = min(req[i .. i+W])
    while (tl > h && req[dq[tl - 1]] >= req[i]) tl--;
    dq[tl++] = i;
    while (dq[h] > i + W) h++;
    gmin[i] = req[dq[h]];
  }
  const rel = Math.exp(-1 / (0.08 * sr));
  let g = 1;
  for (let i = 0; i < n; i++) { g = gmin[i] < g ? gmin[i] : rel * g + (1 - rel) * gmin[i]; gmin[i] = Math.min(g, gmin[i]); }
  let sum = 0, maxRed = 1;
  const ring = new Float32Array(W);
  for (let i = 0; i < W; i++) ring[i] = 1;
  sum = W;
  for (let i = 0; i < n; i++) {
    sum += gmin[i] - ring[i % W];
    ring[i % W] = gmin[i];
    const gg = Math.min(1, sum / W);
    if (gg < maxRed) maxRed = gg;
    L[i] *= gg; R[i] *= gg;
  }
  // 5. safety: nothing above the ceiling
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  if (peak > ceiling) { const s = ceiling / peak; for (let i = 0; i < n; i++) { L[i] *= s; R[i] *= s; } peak = ceiling; }
  return { peakDb: toDb(peak), rmsDb: toDb(rms(L, R)), inputRmsDb: toDb(inputRms), maxReductionDb: toDb(maxRed) };
}
