// Playability rules every generated or authored chart must satisfy.
import { Chart, DIFFICULTIES, DiffChart, LANES } from './types';

/** Minimum time between two separate (non-chord) note times, per difficulty. */
export const MIN_GAP = { easy: 0.3, medium: 0.18, hard: 0.11, champion: 0.075 } as const;
/** Max simultaneous notes. */
export const MAX_CHORD = { easy: 1, medium: 1, hard: 2, champion: 3 } as const;

export function validateDiff(d: DiffChart, diff: keyof typeof MIN_GAP): string[] {
  const errs: string[] = [];
  const n = d.notes;
  const busyUntil = new Array(d.lanes).fill(-1); // sustain end per lane
  let prevT = -Infinity;
  let chordCount = 0;
  for (let i = 0; i < n.length; i++) {
    const a = n[i];
    if (a.lane < 0 || a.lane >= d.lanes) errs.push(`lane out of range at ${a.t}`);
    if (!(a.dur >= 0)) errs.push(`bad dur at ${a.t}`);
    if (a.fret < 0 || a.fret > 5 || a.str < 0 || a.str > 5) errs.push(`bad guitar spot at ${a.t}`);
    if (i > 0 && a.t < n[i - 1].t - 1e-6) errs.push(`unsorted at ${a.t}`);
    const same = Math.abs(a.t - prevT) < 1e-4;
    if (same) {
      chordCount++;
      if (chordCount > MAX_CHORD[diff]) errs.push(`chord too big at ${a.t}`);
      if (n[i - 1].lane === a.lane) errs.push(`duplicate lane in chord at ${a.t}`);
    } else {
      if (a.t - prevT < MIN_GAP[diff] - 1e-4) errs.push(`notes too close at ${a.t.toFixed(3)} (${((a.t - prevT) * 1000).toFixed(0)}ms)`);
      chordCount = 1;
      prevT = a.t;
    }
    // no other note may start while any sustain is held (hand is busy)
    for (let l = 0; l < d.lanes; l++) if (busyUntil[l] > a.t + 1e-4) errs.push(`note during sustain at ${a.t.toFixed(3)}`);
    if (a.dur > 0) busyUntil[a.lane] = Math.max(busyUntil[a.lane], a.t + a.dur);
  }
  // jack spam: no more than 4 consecutive notes on the same lane closer than 0.25s apart
  let run = 1;
  const singles = n.filter((x, i) => !(i > 0 && Math.abs(n[i - 1].t - x.t) < 1e-4) && !(i < n.length - 1 && Math.abs(n[i + 1].t - x.t) < 1e-4));
  for (let i = 1; i < singles.length; i++) {
    if (singles[i].lane === singles[i - 1].lane && singles[i].t - singles[i - 1].t < 0.25) { run++; if (run > 4) { errs.push(`jack spam at ${singles[i].t.toFixed(2)}`); run = 1; } }
    else run = 1;
  }
  return errs;
}

export function validateChart(c: Chart): string[] {
  const errs: string[] = [];
  for (const d of DIFFICULTIES) {
    const dc = c.charts[d];
    if (!dc) { errs.push(`missing ${d}`); continue; }
    if (dc.lanes !== LANES[d]) errs.push(`${d}: lanes ${dc.lanes}`);
    for (const e of validateDiff(dc, d)) errs.push(`${d}: ${e}`);
    if (d === 'easy') {
      // ≈ 1 note per beat max: no two notes inside the same beat interval
      for (let i = 1; i < dc.notes.length; i++) if (dc.notes[i].t - dc.notes[i - 1].t < 60 / c.bpm * 0.9 - 1e-3) { errs.push(`easy: denser than 1/beat at ${dc.notes[i].t.toFixed(2)}`); break; }
    }
    if (dc.phrases.length < 4 || dc.phrases.length > 6) errs.push(`${d}: ${dc.phrases.length} star phrases`);
  }
  return errs;
}
