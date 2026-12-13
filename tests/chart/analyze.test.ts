import { describe, expect, it } from 'vitest';
import { analyzeAudio } from '../../src/chart/analyze';
import { drumTrack, songTrack } from './synth';

describe('analyzeAudio tempo and beats', () => {
  for (const bpm of [120, 150]) {
    for (const [name, make] of [['drums', drumTrack], ['drums+melody', songTrack]] as const) {
      it(`${name} at ${bpm} BPM`, () => {
        const a = analyzeAudio(make(bpm, 40), 22050);
        expect(Math.abs(a.tempo - bpm)).toBeLessThanOrEqual(2);
        // beats every beat, on the true grid (track starts at 0.5 s)
        const period = 60 / bpm;
        expect(a.beats.length).toBeGreaterThan((39 - 1) / period * 0.9);
        for (const b of a.beats) {
          const x = (b - 0.5) / period;
          expect(Math.abs(x - Math.round(x)) * period).toBeLessThan(0.03);
        }
        expect(a.chroma.length).toBe(a.nFrames * 12);
        expect(a.onsets.low.length).toBeGreaterThan(0);
        expect(a.onsets.high.length).toBeGreaterThan(0);
      });
    }
  }

  it('handles 44.1 kHz input', () => {
    const a = analyzeAudio(drumTrack(120, 30, 44100), 44100);
    expect(Math.abs(a.tempo - 120)).toBeLessThanOrEqual(2);
    expect(a.duration).toBeCloseTo(30, 3);
  });

  it('reports step-2 progress up to 1', () => {
    const steps: number[] = [];
    analyzeAudio(drumTrack(120, 10), 22050, (s, f) => { expect(s).toBe(2); steps.push(f); });
    expect(steps.length).toBeGreaterThan(3);
    expect(steps[steps.length - 1]).toBe(1);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThanOrEqual(steps[i - 1]);
  });

  it('survives silence and very short input', () => {
    expect(() => analyzeAudio(new Float32Array(22050 * 5), 22050)).not.toThrow();
    expect(() => analyzeAudio(new Float32Array(100), 22050)).not.toThrow();
  });
});
