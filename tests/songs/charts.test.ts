import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { validateChart } from '../../src/chart/validate';
import { DIFFICULTIES, type Chart } from '../../src/chart/types';
import { BUILTIN_SONGS } from '../../src/songs/index';

const DIR = path.resolve(__dirname, '../../public/songs');
const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.chart.json')) : [];
const load = (f: string) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) as Chart;

describe('built-in song charts', () => {
  it('there is a chart for every built-in song', () => {
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const s of BUILTIN_SONGS) expect(files).toContain(`${s.id}.chart.json`);
  });

  it('bpm 90..170 and all distinct', () => {
    const bpms = files.map((f) => load(f).bpm);
    for (const b of bpms) { expect(b).toBeGreaterThanOrEqual(90); expect(b).toBeLessThanOrEqual(170); }
    expect(new Set(bpms).size).toBe(bpms.length);
  });

  for (const f of files) {
    describe(f, () => {
      const c = load(f);
      it('passes validateChart with zero errors', () => expect(validateChart(c)).toEqual([]));
      it('lasts 130..180 s', () => { expect(c.duration).toBeGreaterThanOrEqual(130); expect(c.duration).toBeLessThanOrEqual(180); });
      it('note counts increase with difficulty', () => {
        const n = DIFFICULTIES.map((d) => c.charts[d].notes.length);
        expect(n[0]).toBeLessThan(n[1]);
        expect(n[1]).toBeLessThan(n[2]);
        expect(n[2]).toBeLessThanOrEqual(n[3]);
      });
      it('every note (and sustain) is inside the song', () => {
        for (const d of DIFFICULTIES) for (const n of c.charts[d].notes) {
          expect(n.t).toBeGreaterThan(0);
          expect(n.t + n.dur).toBeLessThan(c.duration);
        }
      });
      it('beat grid matches bpm and offset', () => {
        expect(c.beats[0]).toBeCloseTo(c.offset, 4);
        for (let i = 1; i < c.beats.length; i++) expect(c.beats[i] - c.beats[i - 1]).toBeCloseTo(60 / c.bpm, 3);
      });
      it('star phrases are the same on every difficulty and hold notes', () => {
        const ref = JSON.stringify(c.charts.easy.phrases);
        for (const d of DIFFICULTIES) {
          expect(JSON.stringify(c.charts[d].phrases)).toBe(ref);
          for (const p of c.charts[d].phrases) expect(c.charts[d].notes.some((n) => n.star && n.t >= p.start && n.t <= p.end)).toBe(true);
        }
      });
      it('matches its BUILTIN_SONGS entry', () => {
        const s = BUILTIN_SONGS.find((x) => `${x.id}.chart.json` === f)!;
        expect(s).toBeTruthy();
        expect(s.bpm).toBe(c.bpm);
        expect(Math.abs(s.duration - c.duration)).toBeLessThan(0.01);
        expect(s.audio).toBe(`songs/${s.id}.ogg`);
        expect(s.chart).toBe(`songs/${s.id}.chart.json`);
      });
    });
  }
});
