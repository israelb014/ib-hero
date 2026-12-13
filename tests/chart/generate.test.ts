import { describe, expect, it } from 'vitest';
import { analyzeAudio } from '../../src/chart/analyze';
import { buildChartFromAnalysis, generateChart } from '../../src/chart/generate';
import { CHART_VERSION, Chart, DIFFICULTIES, LANES } from '../../src/chart/types';
import { validateChart } from '../../src/chart/validate';
import { drumTrack, melodyTrack, songTrack } from './synth';

const SR = 22050;
const songs: [string, () => Float32Array][] = [
  ['drums 120', () => drumTrack(120, 60)],
  ['drums 150', () => drumTrack(150, 60)],
  ['melody 120', () => melodyTrack(120, 60)],
  ['song 150', () => songTrack(150, 75)],
];
const cache = new Map<string, Chart>();
function chartOf(name: string, make: () => Float32Array): Chart {
  let c = cache.get(name);
  if (!c) cache.set(name, (c = generateChart(make(), SR, 42)));
  return c;
}
const times = (c: Chart, d: (typeof DIFFICULTIES)[number]) => [...new Set(c.charts[d].notes.map((n) => n.t))];

describe('generateChart', () => {
  for (const [name, make] of songs) {
    describe(name, () => {
      it('passes validateChart with zero errors', () => {
        expect(validateChart(chartOf(name, make))).toEqual([]);
      });

      it('has header fields, lane counts and in-range notes', () => {
        const c = chartOf(name, make);
        expect(c.version).toBe(CHART_VERSION);
        expect(c.offset).toBe(c.beats[0]);
        expect(c.bpm).toBeGreaterThanOrEqual(80);
        expect(c.bpm).toBeLessThanOrEqual(180);
        for (const d of DIFFICULTIES) {
          const dc = c.charts[d];
          expect(dc.lanes).toBe(LANES[d]);
          expect(dc.notes.length).toBeGreaterThan(10);
          for (let i = 0; i < dc.notes.length; i++) {
            const n = dc.notes[i];
            expect(n.t).toBeGreaterThanOrEqual(1.0);
            expect(n.t + n.dur).toBeLessThanOrEqual(c.duration - 0.3 + 1e-9);
            expect(n.pc).toBeGreaterThanOrEqual(0);
            expect(n.pc).toBeLessThan(12);
            if (i) {
              const p = dc.notes[i - 1];
              expect(n.t > p.t || (n.t === p.t && n.lane > p.lane)).toBe(true);
            }
          }
          // every lane used in the 5-lane charts
          if (dc.lanes >= 4) for (let l = 0; l < dc.lanes; l++) expect(dc.notes.some((n) => n.lane === l)).toBe(true);
        }
      });

      it('density ordering easy < medium < hard <= champion, easy <= 1 note per beat', () => {
        const c = chartOf(name, make);
        const [e, m, h, ch] = DIFFICULTIES.map((d) => times(c, d).length);
        expect(e).toBeLessThan(m);
        expect(m).toBeLessThan(h);
        expect(h).toBeLessThanOrEqual(ch);
        const beatsInSong = (c.duration * c.bpm) / 60;
        expect(e).toBeLessThanOrEqual(beatsInSong);
      });

      it('star phrases: 4-6, same ranges in every difficulty, >= 4 notes each', () => {
        const c = chartOf(name, make);
        const ref = JSON.stringify(c.charts.easy.phrases);
        for (const d of DIFFICULTIES) {
          const dc = c.charts[d];
          expect(dc.phrases.length).toBeGreaterThanOrEqual(4);
          expect(dc.phrases.length).toBeLessThanOrEqual(6);
          expect(JSON.stringify(dc.phrases)).toBe(ref);
          for (const ph of dc.phrases) {
            const inside = dc.notes.filter((n) => n.t >= ph.start && n.t < ph.end);
            expect(new Set(inside.map((n) => n.t)).size).toBeGreaterThanOrEqual(4);
            expect(inside.every((n) => n.star)).toBe(true);
          }
          const starred = dc.notes.filter((n) => n.star);
          expect(starred.every((n) => dc.phrases.some((ph) => n.t >= ph.start && n.t < ph.end))).toBe(true);
        }
      });
    });
  }

  it('chords only in hard (2) and champion (<= 3)', () => {
    const c = chartOf('drums 120', () => drumTrack(120, 60));
    const maxChord = (d: (typeof DIFFICULTIES)[number]) => {
      const m = new Map<number, number>();
      for (const n of c.charts[d].notes) m.set(n.t, (m.get(n.t) ?? 0) + 1);
      return Math.max(...m.values());
    };
    expect(maxChord('easy')).toBe(1);
    expect(maxChord('medium')).toBe(1);
    expect(maxChord('hard')).toBeLessThanOrEqual(2);
    expect(maxChord('champion')).toBeLessThanOrEqual(3);
    expect(maxChord('champion')).toBeGreaterThanOrEqual(2);
  });

  it('held tones become sustains in every difficulty', () => {
    const c = chartOf('melody 120', () => melodyTrack(120, 60));
    for (const d of DIFFICULTIES) {
      const sus = c.charts[d].notes.filter((n) => n.dur > 0);
      expect(sus.length).toBeGreaterThanOrEqual(5);
      // held notes ring ~3 beats (1.5 s) in the synth; sustains should be at least a beat
      for (const n of sus) expect(n.dur).toBeGreaterThanOrEqual(0.5 * 0.75);
    }
  });

  it('melody contour: rising notes move right, falling move left (mostly)', () => {
    const c = chartOf('melody 120', () => melodyTrack(120, 60));
    const ns = c.charts.champion.notes;
    let agree = 0, total = 0;
    for (let i = 1; i < ns.length; i++) {
      const a = ns[i - 1], b = ns[i];
      if (b.t === a.t || b.t - a.t > 0.6) continue;
      const d = ((((b.pc - a.pc) % 12) + 18) % 12) - 6;
      if (d === 0) continue;
      total++;
      if (Math.sign(b.lane - a.lane) === Math.sign(d)) agree++;
    }
    expect(total).toBeGreaterThan(10);
    expect(agree / total).toBeGreaterThan(0.6);
  });

  it('is deterministic; a different seed changes only tie-breaks (lanes), never times', () => {
    const s = songTrack(150, 75);
    const a1 = generateChart(s, SR, 7);
    const a2 = generateChart(s.slice(), SR, 7);
    expect(a2).toEqual(a1);
    const b = generateChart(s, SR, 8);
    for (const d of DIFFICULTIES) {
      expect(b.charts[d].notes.map((n) => [n.t, n.dur])).toEqual(a1.charts[d].notes.map((n) => [n.t, n.dur]));
      expect(b.charts[d].phrases).toEqual(a1.charts[d].phrases);
    }
    expect(b.beats).toEqual(a1.beats);
  });

  it('buildChartFromAnalysis equals generateChart and reports step-3 progress', () => {
    const s = drumTrack(120, 30);
    const steps: [number, number][] = [];
    const a = analyzeAudio(s, SR);
    const c = buildChartFromAnalysis(a, 3, (st, f) => steps.push([st, f]));
    expect(c).toEqual(generateChart(s, SR, 3));
    expect(steps.every(([st]) => st === 3)).toBe(true);
    expect(steps[steps.length - 1][1]).toBe(1);
  });

  it('degenerate input (silence, short clip) still yields a valid chart shape', () => {
    for (const s of [new Float32Array(SR * 20), drumTrack(120, 6)]) {
      const c = generateChart(s, SR, 1);
      for (const d of DIFFICULTIES) {
        expect(c.charts[d].lanes).toBe(LANES[d]);
        expect(c.charts[d].phrases.length).toBeGreaterThanOrEqual(4);
      }
      expect(validateChart(c).filter((e) => !e.includes('star phrases'))).toEqual([]);
    }
  });
});
