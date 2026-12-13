// Hand-authored charts for the built-in songs, derived from the score (not from audio).
// The lead melody drives the notes; where the lead rests for 2+ beats the rhythm guitar fills in.
import { CHART_VERSION, DIFFICULTIES, LANES, type Chart, type DiffChart, type Difficulty, type Note, type StarPhrase } from '../chart/types';
import { MIN_GAP, MAX_CHORD } from '../chart/validate';
import { guitarSpot } from '../chart/guitar';
import { songTiming, type SongDef } from './types';

interface Src {
  b: number;        // beat
  d: number;        // length in beats
  m: number;        // midi pitch used for the contour
  pc: number;       // pitch class of the sounding note
  strength: number; // 0 downbeat, 1 beat, 2 eighth, 3 sixteenth / triplet
  accent: number;   // 2 crash downbeat, 1 power-chord stab, 0 none
  rootPc: number;   // chord root under the note
}

const EPS = 1e-4;
const SHAPE_IV = { '5': 7, '6': 9, '7': 10, '1': 0 } as const;

function strengthOf(b: number, swing: boolean): number {
  const fl = Math.floor(b + 1e-6);
  const fr = b - fl;
  if (fr < 1e-3 || fr > 1 - 1e-3) return fl % 4 === 0 ? 0 : 1;
  if (swing ? Math.abs(fr - 2 / 3) < 1e-3 : Math.abs(fr - 0.5) < 1e-3) return 2;
  return 3;
}

function chordPcAt(song: SongDef, b: number): number {
  for (const c of song.chords) if (b >= c.b - 1e-6 && b < c.b + c.d - 1e-6) return c.pc;
  return -1;
}

/** Score events that the charts follow: the lead, plus the rhythm guitar wherever the lead rests. */
export function chartSource(song: SongDef): Src[] {
  const crash = new Set(song.drums.filter((h) => h.k === 'crash').map((h) => h.b.toFixed(3)));
  const stab = new Set(song.guitar.filter((g) => g.accent).map((g) => g.b.toFixed(3)));
  const mk = (b: number, d: number, m: number, pc: number): Src => {
    const key = b.toFixed(3);
    const rootPc = chordPcAt(song, b);
    return { b, d, m, pc, strength: strengthOf(b, song.swing), accent: crash.has(key) ? 2 : stab.has(key) ? 1 : 0, rootPc: rootPc < 0 ? pc : rootPc };
  };
  const out: Src[] = song.lead.map((n) => mk(n.b, Math.min(n.d, song.totalBeats - n.b), n.m, n.m % 12));
  // gaps of the lead line (>= 2 beats) are filled with the rhythm guitar part
  const lead = [...song.lead].sort((a, b) => a.b - b.b);
  const gaps: [number, number][] = [];
  let cursor = 0;
  for (const n of lead) {
    if (n.b - cursor >= 2 - 1e-6) gaps.push([cursor, n.b]);
    cursor = Math.max(cursor, n.b + n.d);
  }
  if (song.totalBeats - cursor >= 2 - 1e-6) gaps.push([cursor, song.totalBeats]);
  for (const [g0, g1] of gaps) {
    for (const g of song.guitar) {
      if (g.b < g0 + (g0 > 0 ? 0.25 : 0) - 1e-6 || g.b > g1 - 0.5 + 1e-6) continue;
      const m = g.root + 12 + SHAPE_IV[g.shape];
      out.push(mk(g.b, Math.min(g.d, g1 - g.b), m, m % 12));
    }
  }
  out.sort((a, b) => a.b - b.b);
  return out.filter((s, i) => i === 0 || Math.abs(s.b - out[i - 1].b) > 1e-6);
}

/** Pick notes for one difficulty: filter by rhythmic level, then thin to the minimum gap by priority. */
function selectNotes(src: Src[], diff: Difficulty, spb: number): Src[] {
  const maxStrength = diff === 'easy' ? 1 : diff === 'medium' ? 2 : 3;
  const minGap = diff === 'easy' ? Math.max(MIN_GAP.easy, 0.9 * spb, 0.42) + 0.002 : MIN_GAP[diff] + 0.002;
  const cand = src.filter((s) => s.strength <= maxStrength);
  const order = [...cand].sort((a, b) => a.strength - b.strength || b.accent - a.accent || b.d - a.d || a.b - b.b);
  const keptT: number[] = [];
  const kept: Src[] = [];
  for (const s of order) {
    const t = s.b * spb;
    // binary search neighbours in keptT
    let lo = 0, hi = keptT.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (keptT[mid] < t) lo = mid + 1; else hi = mid; }
    const prev = lo > 0 ? keptT[lo - 1] : -Infinity;
    const next = lo < keptT.length ? keptT[lo] : Infinity;
    if (t - prev < minGap || next - t < minGap) continue;
    keptT.splice(lo, 0, t);
    kept.splice(lo, 0, s);
  }
  return kept;
}

/** Map pitches to lanes per 2-bar block: rank of the pitch inside the block, placed by register. */
function assignLanes(notes: Src[], lanes: number): number[] {
  const lo = Math.min(...notes.map((n) => n.m));
  const hi = Math.max(...notes.map((n) => n.m));
  const norm = (m: number) => (hi > lo ? (m - lo) / (hi - lo) : 0.5);
  const out: number[] = new Array(notes.length);
  const blocks = new Map<number, number[]>();
  notes.forEach((n, i) => {
    const k = Math.floor((n.b + 1e-6) / 8);
    if (!blocks.has(k)) blocks.set(k, []);
    blocks.get(k)!.push(i);
  });
  for (const idx of blocks.values()) {
    const P = [...new Set(idx.map((i) => notes[i].m))].sort((a, b) => a - b);
    const n = P.length;
    for (const i of idx) {
      const r = P.indexOf(notes[i].m);
      let lane: number;
      if (n === 1) lane = Math.round(norm(P[0]) * (lanes - 1));
      else if (n >= lanes) lane = Math.round((r * (lanes - 1)) / (n - 1));
      else {
        const step = Math.min(1.5, (lanes - 1) / (n - 1));
        const span = (n - 1) * step;
        const avg = P.reduce((a, b) => a + b, 0) / n;
        const base = norm(avg) * (lanes - 1 - span);
        lane = Math.round(base + r * step);
      }
      out[i] = Math.max(0, Math.min(lanes - 1, lane));
    }
  }
  return out;
}

export function starRanges(song: SongDef): [number, number][] {
  const sec = (name: string, i: number) => song.sections.filter((s) => s.name === name)[i];
  const len = 16;
  const c0 = sec('chorus', 0), c1 = sec('chorus', 1), c2 = sec('chorus', 2), v1 = sec('verse', 1), so = sec('solo', 0);
  return [
    [c0.start, c0.start + len],
    [v1.start + v1.beats - len, v1.start + v1.beats],
    [c1.start + c1.beats - len, c1.start + c1.beats],
    [so.start, so.start + len],
    [c2.start, c2.start + len],
  ];
}

function buildDiff(song: SongDef, src: Src[], diff: Difficulty): DiffChart {
  const tm = songTiming(song);
  const L = LANES[diff];
  const T = (b: number) => tm.t0 + b * tm.spb;
  const sel = selectNotes(src, diff, tm.spb);
  const lanes = assignLanes(sel, L);
  const notes: Note[] = [];
  sel.forEach((s, i) => {
    const t = T(s.b);
    const sus = s.d >= 1 - 1e-6 ? s.d * tm.spb : 0;
    const group: Note[] = [{ t, lane: lanes[i], dur: sus, pc: s.pc, str: 0, fret: 0 }];
    // chords only in hard / champion, on crash downbeats and power-chord stabs
    const size = Math.min(MAX_CHORD[diff], diff === 'hard' ? (s.accent ? 2 : 1) : diff === 'champion' ? (s.accent === 2 ? 3 : s.accent ? 2 : 1) : 1);
    if (size > 1) {
      const l = lanes[i];
      let ls: number[];
      if (size === 2) ls = [l, l + 1 < L ? l + 1 : l - 1];
      else { const s0 = Math.min(Math.max(l - 1, 0), L - 3); ls = [s0, s0 + 1, s0 + 2]; }
      group.length = 0;
      const others = ls.filter((x) => x !== l).sort((a, b) => a - b);
      group.push({ t, lane: l, dur: 0, pc: s.pc, str: 0, fret: 0 });
      others.forEach((x) => group.push({ t, lane: x, dur: 0, pc: x < l ? s.rootPc : (s.rootPc + 7) % 12, str: 0, fret: 0 }));
      group.sort((a, b) => a.lane - b.lane);
      group[group.length - 1].dur = sus; // only the top note of a chord may be held
    }
    notes.push(...group);
  });
  // cap sustains so the hand is free before the next note
  const times = [...new Set(notes.map((n) => n.t))].sort((a, b) => a - b);
  for (const n of notes) {
    if (n.dur <= 0) continue;
    const ti = times.indexOf(n.t);
    const next = ti + 1 < times.length ? times[ti + 1] : tm.duration;
    const gap = Math.max(0.08, 0.15 * tm.spb);
    n.dur = Math.min(n.dur * 0.97, next - n.t - gap, tm.duration - n.t - 0.1);
    if (n.dur < 0.25) n.dur = 0;
  }
  // break up long runs on one lane (validator: max 4 in a row closer than 0.25 s)
  const isChord = (i: number) => (i > 0 && Math.abs(notes[i - 1].t - notes[i].t) < EPS) || (i < notes.length - 1 && Math.abs(notes[i + 1].t - notes[i].t) < EPS);
  let run = 1;
  let prev: Note | null = null;
  for (let i = 0; i < notes.length; i++) {
    if (isChord(i)) continue;
    const n = notes[i];
    if (prev && n.lane === prev.lane && n.t - prev.t < 0.25) {
      run++;
      if (run > 4) {
        n.lane = n.lane + 1 < L && (n.lane < (L - 1) / 2 || n.lane === 0) ? n.lane + 1 : n.lane - 1;
        run = 1;
      }
    } else run = 1;
    prev = n;
  }
  // guitar positions, smooth hand movement
  let spot: { str: number; fret: number } | undefined;
  for (const n of notes) {
    spot = guitarSpot(n.pc, spot, n.lane / (L - 1));
    n.str = spot.str;
    n.fret = spot.fret;
  }
  // star phrases: same beat ranges on every difficulty
  const phrases: StarPhrase[] = starRanges(song).map(([b0, b1]) => ({ start: r5(T(b0) - 0.002), end: r5(T(b1) - 0.01) }));
  for (const p of phrases) {
    const inside = notes.filter((n) => n.t >= p.start && n.t <= p.end);
    if (!inside.length) throw new Error(`${song.id} ${diff}: empty star phrase at ${p.start}`);
    for (const n of inside) n.star = true;
  }
  for (const n of notes) { n.t = r5(n.t); n.dur = r5(n.dur); }
  notes.sort((a, b) => a.t - b.t || a.lane - b.lane);
  return { lanes: L, notes, phrases };
}

const r5 = (x: number) => Math.round(x * 1e5) / 1e5;

export function buildChart(song: SongDef): Chart {
  const tm = songTiming(song);
  const src = chartSource(song);
  const beats: number[] = [];
  for (let k = 0; tm.offset + k * tm.spb < tm.duration - 1e-6; k++) beats.push(r5(tm.offset + k * tm.spb));
  const charts = {} as Record<Difficulty, DiffChart>;
  for (const d of DIFFICULTIES) charts[d] = buildDiff(song, src, d);
  return { version: CHART_VERSION, bpm: song.bpm, offset: r5(tm.offset), beats, duration: tm.duration, charts };
}
