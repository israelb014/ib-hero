import { expect, it } from 'vitest';
import { analyzeAudio } from '../../src/chart/analyze';
import { buildChartFromAnalysis } from '../../src/chart/generate';
import { validateChart } from '../../src/chart/validate';
import { songTrack } from './synth';

it('4-minute 22050 Hz song analyzes in under 4 s', () => {
  const s = songTrack(128, 240);
  const t0 = performance.now();
  const a = analyzeAudio(s, 22050);
  const t1 = performance.now();
  const c = buildChartFromAnalysis(a, 1);
  const t2 = performance.now();
  console.log(`analyze ${(t1 - t0).toFixed(0)} ms, build ${(t2 - t1).toFixed(0)} ms`);
  expect(t1 - t0).toBeLessThan(4000);
  expect(t2 - t0).toBeLessThan(5000);
  expect(Math.abs(a.tempo - 128)).toBeLessThanOrEqual(2);
  expect(validateChart(c)).toEqual([]);
});
