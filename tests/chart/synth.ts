// Deterministic synthetic test audio for chart generator tests.

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function kick(out: Float32Array, sr: number, t: number, amp: number) {
  const s0 = Math.round(t * sr);
  const len = Math.round(0.25 * sr);
  let ph = 0;
  for (let i = 0; i < len && s0 + i < out.length; i++) {
    const tt = i / sr;
    const f = 50 + 90 * Math.exp(-tt * 30);
    ph += (2 * Math.PI * f) / sr;
    out[s0 + i] += amp * Math.sin(ph) * Math.exp(-tt * 12);
  }
}

function noiseBurst(out: Float32Array, sr: number, t: number, amp: number, decay: number, hp: number, r: () => number) {
  const s0 = Math.round(t * sr);
  const len = Math.round((5 / decay) * sr);
  let prev = 0;
  for (let i = 0; i < len && s0 + i < out.length; i++) {
    const n = r() * 2 - 1;
    const v = hp ? n - prev : n; // crude high-pass
    prev = n;
    out[s0 + i] += amp * v * Math.exp((-i / sr) * decay);
  }
}

function tone(out: Float32Array, sr: number, t: number, dur: number, midi: number, amp: number) {
  const s0 = Math.round(t * sr);
  const len = Math.round(dur * sr);
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const att = Math.round(0.005 * sr), rel = Math.round(0.03 * sr);
  for (let i = 0; i < len && s0 + i < out.length; i++) {
    const env = Math.min(1, i / att, (len - i) / rel);
    const ph = (2 * Math.PI * f * i) / sr;
    out[s0 + i] += amp * env * (Math.sin(ph) + 0.3 * Math.sin(2 * ph) + 0.1 * Math.sin(3 * ph));
  }
}

/** Rock-ish drum loop: kick on 1/3 (+ "and of 3"), snare 2/4, hats on 8ths, 16th fill every 4th bar. */
export function drumTrack(bpm: number, seconds: number, sr = 22050, seed = 1): Float32Array {
  const out = new Float32Array(Math.round(seconds * sr));
  const r = rng(seed);
  const beat = 60 / bpm;
  const start = 0.5;
  for (let b = 0; start + b * beat < seconds - 0.5; b++) {
    const t = start + b * beat;
    const inBar = b % 4;
    const bar = Math.floor(b / 4);
    if (inBar === 0 || inBar === 2) kick(out, sr, t, 0.8);
    if (inBar === 2) kick(out, sr, t + beat / 2, 0.5);
    if (inBar === 1 || inBar === 3) noiseBurst(out, sr, t, 0.5, 18, 0, r);
    noiseBurst(out, sr, t, 0.15, 60, 1, r);
    noiseBurst(out, sr, t + beat / 2, 0.12, 60, 1, r);
    if (bar % 4 === 3 && inBar >= 2) {
      noiseBurst(out, sr, t + beat / 4, 0.3, 25, 0, r);
      noiseBurst(out, sr, t + (3 * beat) / 4, 0.3, 25, 0, r);
    }
  }
  return out;
}

/** Sine melody with held notes: 4 quarter notes then a 3-beat hold (+1 beat rest), soft kick on the downbeat. */
export function melodyTrack(bpm: number, seconds: number, sr = 22050): Float32Array {
  const out = new Float32Array(Math.round(seconds * sr));
  const beat = 60 / bpm;
  const start = 0.5;
  const phrases = [
    [60, 62, 64, 67, 69],
    [69, 67, 65, 64, 60],
    [57, 60, 62, 64, 67],
    [72, 71, 69, 67, 64],
  ];
  for (let p = 0; start + (p * 8 + 8) * beat < seconds - 0.5; p++) {
    const t0 = start + p * 8 * beat;
    const ph = phrases[p % phrases.length];
    for (let i = 0; i < 4; i++) tone(out, sr, t0 + i * beat, beat * 0.9, ph[i], 0.3);
    tone(out, sr, t0 + 4 * beat, beat * 3, ph[4], 0.3);
    kick(out, sr, t0, 0.3);
  }
  return out;
}

/** Mix of drums and melody. */
export function songTrack(bpm: number, seconds: number, sr = 22050): Float32Array {
  const d = drumTrack(bpm, seconds, sr, 7);
  const m = melodyTrack(bpm, seconds, sr);
  for (let i = 0; i < d.length; i++) d[i] = 0.7 * d[i] + 0.6 * m[i];
  return d;
}
