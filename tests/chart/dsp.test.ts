import { describe, expect, it } from 'vitest';
import { fft, hann, medianFilter, stftMag } from '../../src/chart/dsp';

describe('dsp', () => {
  it('fft matches a naive DFT', () => {
    const n = 64;
    const re = new Float32Array(n), im = new Float32Array(n);
    for (let i = 0; i < n; i++) { re[i] = Math.sin(i * 0.7) + 0.3 * Math.cos(i * 2.1); im[i] = 0.1 * i % 1; }
    const r0 = Float64Array.from(re), i0 = Float64Array.from(im);
    fft(re, im);
    for (let k = 0; k < n; k++) {
      let sr = 0, si = 0;
      for (let t = 0; t < n; t++) {
        const a = (-2 * Math.PI * k * t) / n;
        sr += r0[t] * Math.cos(a) - i0[t] * Math.sin(a);
        si += r0[t] * Math.sin(a) + i0[t] * Math.cos(a);
      }
      expect(re[k]).toBeCloseTo(sr, 3);
      expect(im[k]).toBeCloseTo(si, 3);
    }
  });

  it('hann window is periodic and peaks at 1', () => {
    const w = hann(8);
    expect(w[0]).toBe(0);
    expect(w[4]).toBeCloseTo(1, 6);
    expect(w[1]).toBeCloseTo(w[7], 6);
  });

  it('stft finds a sine in the right bin (packed two-frame FFT)', () => {
    const sr = 22050, n = 1024, f = 1000;
    const x = new Float32Array(sr);
    for (let i = 0; i < x.length; i++) x[i] = Math.sin((2 * Math.PI * f * i) / sr);
    const { mags, nFrames, nBins } = stftMag(x, n, 256);
    for (const t of [10, 11, 40]) {
      let best = 0;
      for (let k = 0; k < nBins; k++) if (mags[t * nBins + k] > mags[t * nBins + best]) best = k;
      expect(best).toBe(Math.round((f * n) / sr));
    }
    expect(nFrames).toBe(Math.floor(x.length / 256) + 1);
  });

  it('median filter', () => {
    expect([...medianFilter([1, 9, 2, 8, 3], 3)]).toEqual([5, 2, 8, 3, 5.5]);
  });
});
