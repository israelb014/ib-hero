// Automatic note-chart generator: audio -> Analysis -> 4 difficulties.
import { analyzeAudio, Analysis, Band, BANDS } from './analyze';
import { quantile } from './dsp';
import { guitarSpot } from './guitar';
import { Chart, CHART_VERSION, DIFFICULTIES, Difficulty, DiffChart, LANES, Note, StarPhrase } from './types';
import { MAX_CHORD, MIN_GAP } from './validate';

/** Small seeded PRNG (used only for tie-breaking). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateChart(
  samples: Float32Array,
  sampleRate: number,
  seed: number,
  onProgress?: (step: 2 | 3, frac: number) => void,
): Chart {
  const a = analyzeAudio(samples, sampleRate, onProgress);
  return buildChartFromAnalysis(a, seed, onProgress);
}

// ---------------------------------------------------------------- constants

const LEAD_IN = 1.0;          // first allowed note time (s)
const TAIL = 0.3;             // no notes in the final TAIL seconds
const GAP_MARGIN = 0.002;     // safety margin over the validator gaps (s)
const LEVEL_WEIGHT = [1, 0.8, 0.6]; // beat, 8th, 16th
/** target average densities (notes per second) */
const RATE = { champion: 6.5, hard: 4.0, medium: 2.5 } as const;
const EASY_PER_BEAT = 0.75;
const JACK_RUN = 2;           // max consecutive same-lane singles closer than JACK_DT
const JACK_DT = 0.5;

const TONAL = 0.15;           // min chroma max/sum to trust the pitch class

const r3 = (x: number) => Math.round(x * 1000) / 1000;

// ---------------------------------------------------------------- beat grid

class Grid {
  readonly b: number[];
  private pFirst: number;
  private pLast: number;
  constructor(beats: number[], period: number) {
    this.b = beats;
    this.pFirst = beats.length > 1 ? beats[1] - beats[0] : period;
    this.pLast = beats.length > 1 ? beats[beats.length - 1] - beats[beats.length - 2] : period;
  }
  /** nearest 1/16 grid index for time t */
  index(t: number): number {
    const b = this.b;
    const n = b.length;
    if (t <= b[0]) return Math.round((t - b[0]) / (this.pFirst / 4));
    if (t >= b[n - 1]) return 4 * (n - 1) + Math.round((t - b[n - 1]) / (this.pLast / 4));
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m] <= t) lo = m; else hi = m; }
    return 4 * lo + Math.round((4 * (t - b[lo])) / (b[lo + 1] - b[lo]));
  }
  time(g: number): number {
    const b = this.b;
    const n = b.length;
    if (g <= 0) return b[0] + (g * this.pFirst) / 4;
    if (g >= 4 * (n - 1)) return b[n - 1] + ((g - 4 * (n - 1)) * this.pLast) / 4;
    const i = Math.floor(g / 4);
    return b[i] + ((g - 4 * i) * (b[i + 1] - b[i])) / 4;
  }
  beatLen(g: number): number {
    const i = Math.floor(g / 4) * 4;
    return this.time(i + 4) - this.time(i);
  }
}

// ---------------------------------------------------------------- candidates

interface Cand {
  g: number;
  t: number;
  frame: number;
  band: Record<Band, number>;
  strength: number;
  level: number;     // 0 beat, 1 8th, 2 16th
  score: number;
  pc: number;
  pc2: number;
  tonal: number;     // max/sum of chroma (1/12 = noise, 1 = pure tone)
  chroma: Float32Array; // unit-norm chroma after the attack
  bright: number;    // 0..1 rank of spectral centroid
  pos: number;       // 0..1 lane position (contour)
}

function chromaAt(a: Analysis, f0: number, f1: number): Float32Array {
  const c = new Float32Array(12);
  const a0 = Math.max(0, f0), a1 = Math.min(a.nFrames - 1, f1);
  for (let f = a0; f <= a1; f++) for (let k = 0; k < 12; k++) c[k] += a.chroma[f * 12 + k];
  return c;
}

function unit(c: Float32Array): Float32Array {
  let s = 0;
  for (let k = 0; k < 12; k++) s += c[k] * c[k];
  const n = Math.sqrt(s);
  const out = new Float32Array(12);
  if (n > 1e-12) for (let k = 0; k < 12; k++) out[k] = c[k] / n;
  return out;
}

function cosSim(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let k = 0; k < 12; k++) s += a[k] * b[k];
  return s;
}

/** signed smallest pitch-class interval from p to q (-6..5) */
function interval(p: number, q: number): number {
  return ((((q - p) % 12) + 18) % 12) - 6;
}

function buildCandidates(a: Analysis, grid: Grid): Cand[] {
  const map = new Map<number, Cand>();
  const tEnd = a.duration - TAIL;
  for (const band of BANDS) {
    for (const p of a.onsets[band]) {
      const g = grid.index(p.t);
      const t = r3(grid.time(g));
      if (t < LEAD_IN || t >= tEnd) continue;
      let c = map.get(g);
      if (!c) {
        c = {
          g, t, frame: p.frame, band: { low: 0, mid: 0, high: 0 }, strength: 0, level: g % 4 === 0 ? 0 : g % 2 === 0 ? 1 : 2,
          score: 0, pc: 0, pc2: 0, tonal: 0, chroma: new Float32Array(12), bright: 0.5, pos: 0.5,
        };
        map.set(g, c);
      }
      if (p.strength > c.band[band]) c.band[band] = p.strength;
      if (p.strength >= Math.max(c.band.low, c.band.mid, c.band.high)) c.frame = p.frame;
    }
  }
  const cands = [...map.values()].sort((x, y) => x.g - y.g);
  const out: Cand[] = [];
  const attack = Math.max(1, Math.round(0.02 * a.fps));
  const body = Math.max(2, Math.round(0.08 * a.fps));
  for (const c of cands) {
    c.strength = c.band.low + c.band.mid + c.band.high;
    if (c.strength < 0.15) continue;
    c.score = c.strength * LEVEL_WEIGHT[c.level];
    const raw = chromaAt(a, c.frame + attack, c.frame + body);
    let sum = 0, best = 0, second = 1;
    for (let k = 0; k < 12; k++) sum += raw[k];
    for (let k = 1; k < 12; k++) if (raw[k] > raw[best]) best = k;
    second = best === 0 ? 1 : 0;
    for (let k = 0; k < 12; k++) if (k !== best && raw[k] > raw[second]) second = k;
    c.pc = best;
    c.pc2 = second;
    c.tonal = sum > 1e-9 ? raw[best] / sum : 0;
    c.chroma = unit(raw);
    let cs = 0, cn = 0;
    for (let f = c.frame; f <= Math.min(a.nFrames - 1, c.frame + body); f++) { cs += a.centroid[f]; cn++; }
    c.bright = Math.log(1 + (cn ? cs / cn : 0));
    out.push(c);
  }
  // drop weak detections relative to the local level (release clicks, bleed)
  {
    const st = out.map((c) => c.strength);
    const keepIdx: boolean[] = [];
    let lo = 0, hi = 0;
    for (let i = 0; i < out.length; i++) {
      while (out[lo].t < out[i].t - 3) lo++;
      while (hi + 1 < out.length && out[hi + 1].t <= out[i].t + 3) hi++;
      const med = quantile(st.slice(lo, hi + 1), 0.5);
      keepIdx.push(st[i] >= 0.25 * med);
    }
    const kept = out.filter((_, i) => keepIdx[i]);
    out.length = 0;
    out.push(...kept);
  }
  // brightness -> rank 0..1
  const order = out.map((c, i) => [c.bright, i] as const).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  order.forEach(([, i], r) => { out[i].bright = order.length > 1 ? r / (order.length - 1) : 0.5; });
  // contour position: melody motion + brightness/band target
  let pos = 0.5;
  let prev: Cand | undefined;
  for (const c of out) {
    const tot = c.strength || 1;
    const bandBias = (c.band.mid * 0.5 + c.band.high * 1) / tot;
    const target = 0.5 * c.bright + 0.4 * bandBias + 0.05;
    let d = 0;
    if (prev && prev.tonal > TONAL && c.tonal > TONAL) d = interval(prev.pc, c.pc);
    const tonal = Math.min(1, Math.max(0, (c.tonal - 0.12) * 5));
    const keep = 0.35 + 0.4 * tonal; // tonal music follows the contour more
    pos = keep * (pos + 0.08 * d) + (1 - keep) * target;
    pos = Math.min(1, Math.max(0, pos));
    c.pos = pos;
    prev = c;
  }
  // spread over the whole fretboard: blend the raw position with monotonic rank equalizations,
  // global (whole song) and local (+-6 s), which keep the contour order but use all lanes
  const n = out.length;
  const raw = out.map((c) => c.pos);
  const gRank = new Float64Array(n);
  const byPos = raw.map((p, i) => [p, i] as const).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  byPos.forEach(([, i], r) => { gRank[i] = n > 1 ? r / (n - 1) : 0.5; });
  let lo = 0, hi = 0;
  for (let i = 0; i < n; i++) {
    const t = out[i].t;
    while (out[lo].t < t - 6) lo++;
    while (hi + 1 < n && out[hi + 1].t <= t + 6) hi++;
    let below = 0, equal = 0;
    for (let j = lo; j <= hi; j++) {
      if (j === i) continue;
      if (raw[j] < raw[i]) below++;
      else if (raw[j] === raw[i]) equal++;
    }
    const m = hi - lo;
    const lRank = m > 0 ? (below + 0.5 * equal) / m : 0.5;
    out[i].pos = 0.2 * raw[i] + 0.3 * gRank[i] + 0.5 * lRank;
  }
  return out;
}

// ---------------------------------------------------------------- selection

/** keep the best-scoring candidates so the average density ~= rate, with a per-bar cap */
function thin(pool: Cand[], rate: number, grid: Grid, maxCount = Infinity): Cand[] {
  if (pool.length < 2) return pool.slice();
  const span = Math.max(1, pool[pool.length - 1].t - pool[0].t);
  const K = Math.max(1, Math.min(Math.round(rate * span), Math.floor(maxCount)));
  let keep = pool;
  if (pool.length > K) {
    const ranked = pool.map((c, i) => i).sort((i, j) => pool[j].score - pool[i].score || i - j);
    const set = new Set(ranked.slice(0, K));
    keep = pool.filter((_, i) => set.has(i));
  }
  // per-bar cap so busy passages don't take everything
  const byBar = new Map<number, Cand[]>();
  for (const c of keep) {
    const bar = Math.floor(c.g / 16);
    let l = byBar.get(bar);
    if (!l) byBar.set(bar, (l = []));
    l.push(c);
  }
  const out: Cand[] = [];
  for (const [bar, list] of byBar) {
    const barDur = grid.time((bar + 1) * 16) - grid.time(bar * 16);
    const cap = Math.max(2, Math.ceil(rate * barDur * 1.6));
    if (list.length <= cap) out.push(...list);
    else out.push(...list.slice().sort((x, y) => y.score - x.score || x.g - y.g).slice(0, cap));
  }
  return out.sort((x, y) => x.g - y.g);
}

/** enforce a minimum gap between consecutive notes, keeping the stronger one */
function enforceGap(list: Cand[], gap: number): Cand[] {
  const out: Cand[] = [];
  for (const c of list) {
    const last = out[out.length - 1];
    if (!last || c.t - last.t >= gap) out.push(c);
    else if (c.score > last.score) out[out.length - 1] = c;
  }
  return out;
}

// ---------------------------------------------------------------- lanes

interface PNote { c: Cand; lane: number; extra: number[]; dur: number }

function assignLanes(list: Cand[], N: number, beatLen: (g: number) => number): PNote[] {
  const out: PNote[] = [];
  let prev: PNote | undefined;
  for (const c of list) {
    let lane = Math.min(N - 1, Math.max(0, Math.round(c.pos * (N - 1))));
    if (prev) {
      const dt = c.t - prev.c.t;
      const pl = prev.lane;
      if (dt < 2 * beatLen(c.g) && prev.c.tonal > TONAL && c.tonal > TONAL) {
        const d = interval(prev.c.pc, c.pc);
        if (d > 0 && lane <= pl) lane = Math.min(N - 1, pl + 1);
        else if (d < 0 && lane >= pl) lane = Math.max(0, pl - 1);
        else if (d === 0) lane = pl;
      }
      // fast notes: limit hand jumps
      if (dt < 0.2 && Math.abs(lane - pl) > 2) lane = pl + Math.sign(lane - pl) * 2;
    }
    const p: PNote = { c, lane, extra: [], dur: 0 };
    out.push(p);
    prev = p;
  }
  return out;
}

function addChords(notes: PNote[], N: number, max: number, thr2: number, thr3: number, rnd: () => number): void {
  if (max < 2) return;
  for (const p of notes) {
    const c = p.c;
    if (c.level !== 0 || c.strength < thr2) continue;
    const want = max >= 3 && c.strength >= thr3 ? 3 : 2;
    const L = p.lane;
    if (want === 2) {
      const size = rnd() < 0.5 ? 1 : 2;
      let other = L >= (N - 1) / 2 ? L - size : L + size;
      if (other < 0 || other >= N) other = L >= (N - 1) / 2 ? L - 1 : L + 1;
      p.extra = [other];
    } else {
      const s = Math.min(N - 3, Math.max(0, L - Math.floor(rnd() * 3)));
      p.extra = [s, s + 1, s + 2].filter((x) => x !== L);
      if (p.extra.length > 2) p.extra = p.extra.slice(0, 2);
    }
  }
}

/** break up same-lane runs among single notes (same rule as the validator, but stricter) */
function fixJacks(notes: PNote[], N: number, rnd: () => number): void {
  let run = 1;
  let prev: PNote | undefined;
  for (const p of notes) {
    if (p.extra.length) continue; // chords are not part of the singles sequence
    if (prev && p.lane === prev.lane && p.c.t - prev.c.t < JACK_DT) {
      run++;
      if (run > JACK_RUN) {
        let dir = p.c.pos * (N - 1) > p.lane ? 1 : p.c.pos * (N - 1) < p.lane ? -1 : rnd() < 0.5 ? -1 : 1;
        if (p.lane + dir < 0 || p.lane + dir >= N) dir = -dir;
        p.lane += dir;
        run = 1;
      }
    } else run = 1;
    prev = p;
  }
}

// ---------------------------------------------------------------- sustains

function addSustains(a: Analysis, notes: PNote[], grid: Grid, tEnd: number): void {
  const fps = a.fps;
  for (let i = 0; i < notes.length; i++) {
    const p = notes[i];
    const c = p.c;
    const beat = grid.beatLen(c.g);
    const nextT = i + 1 < notes.length ? notes[i + 1].c.t : tEnd;
    if (nextT - c.t < 1.25 * beat || c.tonal < 0.2) continue;
    const f0 = c.frame + Math.max(1, Math.round(0.03 * fps));
    let r0 = 0, rn = 0;
    for (let f = f0; f < Math.min(a.nFrames, f0 + 3); f++) { r0 += a.rms[f]; rn++; }
    r0 /= rn || 1;
    if (r0 < 1e-4) continue;
    const fLimit = Math.min(a.nFrames - 1, Math.floor((nextT - 0.25 * beat) * fps));
    let lastGood = f0, bad = 0;
    for (let f = f0; f <= fLimit; f++) {
      const ch = unit(chromaAt(a, f, f));
      const ok = cosSim(ch, c.chroma) >= 0.85 && a.rms[f] >= 0.45 * r0;
      if (ok) { lastGood = f; bad = 0; } else if (++bad > 2) break;
    }
    const stableEnd = lastGood / fps;
    if (stableEnd - c.t < beat) continue; // must ring for at least one beat
    const end = Math.min(stableEnd, nextT - 0.25 * beat, tEnd);
    const dur = Math.floor((end - c.t) * 1000) / 1000;
    if (dur >= 0.75 * beat) p.dur = dur;
  }
}

// ---------------------------------------------------------------- star phrases

function pickPhrases(sets: Record<Difficulty, PNote[]>, grid: Grid, duration: number): StarPhrase[] {
  const all = sets.champion.length ? sets.champion : sets.easy;
  if (!all.length) return fallbackPhrases(duration);
  const first = all[0].c.t, last = all[all.length - 1].c.t;
  const want = Math.min(6, Math.max(4, Math.floor(duration / 35)));
  const counts = (s: number, e: number) => DIFFICULTIES.map((d) => sets[d].filter((p) => p.c.t >= s && p.c.t < e).length);
  for (const beatsLen of [8, 12, 16]) {
    // candidate windows starting on beats
    const g0 = grid.index(first) - (grid.index(first) % 4) - 4;
    const g1 = grid.index(last);
    const wins: { s: number; e: number; score: number; mid: number }[] = [];
    for (let g = g0; g <= g1; g += 4) {
      const s = r3(grid.time(g) - 0.02);
      const e = r3(grid.time(g + 4 * beatsLen) - 0.02);
      if (e > duration) break;
      const cs = counts(s, e);
      const mn = Math.min(...cs);
      if (mn >= 4) wins.push({ s, e, score: cs[0] + 0.1 * mn, mid: (s + e) / 2 });
    }
    if (!wins.length) continue;
    const chosen: { s: number; e: number }[] = [];
    const overlaps = (w: { s: number; e: number }) => chosen.some((c) => w.s < c.e + 0.5 && w.e > c.s - 0.5);
    const segLen = (last - first) / want;
    for (let k = 0; k < want; k++) {
      const segS = first + k * segLen, segE = segS + segLen, center = (segS + segE) / 2;
      let best: (typeof wins)[number] | undefined, bestV = -Infinity;
      for (const w of wins) {
        if (w.mid < segS || w.mid >= segE || overlaps(w)) continue;
        const v = w.score - Math.abs(w.mid - center) / Math.max(1, segLen);
        if (v > bestV) { bestV = v; best = w; }
      }
      if (best) chosen.push(best);
    }
    // fill missing from anywhere
    for (const w of wins.slice().sort((x, y) => y.score - x.score || x.s - y.s)) {
      if (chosen.length >= want) break;
      if (!overlaps(w)) chosen.push(w);
    }
    if (chosen.length >= 4) return chosen.map((w) => ({ start: w.s, end: w.e })).sort((x, y) => x.start - y.start);
  }
  return fallbackPhrases(duration);
}

function fallbackPhrases(duration: number): StarPhrase[] {
  const out: StarPhrase[] = [];
  const span = Math.max(0.4, duration - LEAD_IN);
  for (let k = 0; k < 4; k++) {
    const s = LEAD_IN + (k * span) / 4;
    out.push({ start: r3(s), end: r3(s + (span / 4) * 0.6) });
  }
  return out;
}

// ---------------------------------------------------------------- assemble

function toDiffChart(notes: PNote[], N: number, phrases: StarPhrase[]): DiffChart {
  const out: Note[] = [];
  let prevSpot: { str: number; fret: number } | undefined;
  for (const p of notes) {
    const lanes = [p.lane, ...p.extra].sort((x, y) => x - y);
    const pcs = lanes.length === 1 ? [p.c.pc] : lanes.length === 2 ? [p.c.pc2, p.c.pc] : [p.c.pc, (p.c.pc + 7) % 12, p.c.pc2];
    const star = phrases.some((ph) => p.c.t >= ph.start && p.c.t < ph.end);
    lanes.forEach((lane, i) => {
      const pc = pcs[i % pcs.length];
      const spot = guitarSpot(pc, prevSpot, N > 1 ? lane / (N - 1) : 0.5);
      prevSpot = spot;
      const n: Note = { t: p.c.t, lane, dur: p.dur, pc, str: spot.str, fret: spot.fret };
      if (star) n.star = true;
      out.push(n);
    });
  }
  out.sort((x, y) => x.t - y.t || x.lane - y.lane);
  return { lanes: N, notes: out, phrases: phrases.map((ph) => ({ ...ph })) };
}

export function buildChartFromAnalysis(a: Analysis, seed: number, onProgress?: (step: 2 | 3, frac: number) => void): Chart {
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  const bpm = Math.round(Math.min(180, Math.max(80, a.tempo || 120)) * 100) / 100;
  const period = 60 / bpm;
  let beats = a.beats.length >= 2 ? a.beats.slice() : [];
  if (!beats.length) for (let t = 0.5; t < a.duration; t += period) beats.push(t);
  if (!beats.length) beats = [0];
  beats = beats.map((b) => Math.round(b * 10000) / 10000);
  const grid = new Grid(beats, period);
  const tEnd = a.duration - TAIL;
  onProgress?.(3, 0.05);

  const master = buildCandidates(a, grid);
  onProgress?.(3, 0.3);
  const strengths = master.map((c) => c.strength);
  const thr2 = quantile(strengths, 0.96);
  const thr3 = quantile(strengths, 0.985);

  // nested selection: champion ⊇ hard ⊇ medium ⊇ easy
  const champ = enforceGap(thin(master, RATE.champion, grid), MIN_GAP.champion + GAP_MARGIN);
  const q80 = quantile(champ.map((c) => c.strength), 0.8);
  const hard = enforceGap(thin(champ.filter((c) => c.level <= 1 || c.strength >= q80), RATE.hard, grid), MIN_GAP.hard + GAP_MARGIN);
  // each easier level keeps at most ~80% of the next harder one, so sparse songs still get a ladder
  const medium = enforceGap(thin(hard.filter((c) => c.level <= 1), RATE.medium, grid, 0.8 * hard.length), MIN_GAP.medium + GAP_MARGIN);
  const perBeat = new Map<number, Cand>();
  for (const c of medium) {
    const b = Math.floor(c.g / 4);
    const cur = perBeat.get(b);
    if (!cur || c.score > cur.score) perBeat.set(b, c);
  }
  const easyGap = Math.max(MIN_GAP.easy, 0.9 * (60 / bpm)) + 0.003;
  const easyPool = [...perBeat.values()].sort((x, y) => x.g - y.g);
  const easy = enforceGap(thin(easyPool, (EASY_PER_BEAT * bpm) / 60, grid, 0.8 * medium.length), easyGap);
  onProgress?.(3, 0.5);

  const sel: Record<Difficulty, Cand[]> = { easy, medium, hard, champion: champ };
  const sets = {} as Record<Difficulty, PNote[]>;
  DIFFICULTIES.forEach((d, i) => {
    const N = LANES[d];
    const notes = assignLanes(sel[d], N, (g) => grid.beatLen(g));
    addChords(notes, N, MAX_CHORD[d], thr2, thr3, rnd);
    fixJacks(notes, N, rnd);
    addSustains(a, notes, grid, tEnd);
    sets[d] = notes;
    onProgress?.(3, 0.5 + 0.1 * (i + 1));
  });

  const phrases = pickPhrases(sets, grid, a.duration);
  const charts = {} as Record<Difficulty, DiffChart>;
  for (const d of DIFFICULTIES) charts[d] = toDiffChart(sets[d], LANES[d], phrases);
  onProgress?.(3, 1);

  return {
    version: CHART_VERSION,
    bpm,
    offset: beats[0],
    beats,
    duration: Math.round(a.duration * 1000) / 1000,
    charts,
  };
}
