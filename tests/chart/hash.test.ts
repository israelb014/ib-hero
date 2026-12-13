import { describe, expect, it } from 'vitest';
import { hashBytes, hashSamples } from '../../src/chart/hash';

describe('hash', () => {
  it('hashSamples is deterministic and sensitive to content and length', () => {
    const a = new Float32Array(100000).map((_, i) => Math.sin(i * 0.01));
    const b = a.slice();
    expect(hashSamples(a)).toBe(hashSamples(b));
    b[0] += 0.5;
    expect(hashSamples(a)).not.toBe(hashSamples(b));
    expect(hashSamples(a)).not.toBe(hashSamples(a.subarray(0, 99999)));
    const h = hashSamples(a);
    expect(Number.isInteger(h) && h >= 0 && h < 2 ** 32).toBe(true);
  });

  it('hashBytes is SHA-256 hex', async () => {
    const buf = new TextEncoder().encode('abc').buffer as ArrayBuffer;
    expect(await hashBytes(buf)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
