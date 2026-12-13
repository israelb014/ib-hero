// Identity helpers: a fast sample hash (cache key for decoded audio) and SHA-256 of file bytes.

/** Fast deterministic 32-bit hash of decoded samples (strided subset of ~64k values + length). */
export function hashSamples(samples: Float32Array): number {
  const n = samples.length;
  const u = new Uint32Array(samples.buffer, samples.byteOffset, n);
  const stride = Math.max(1, Math.floor(n / 65536));
  let h = 0x811c9dc5 ^ n;
  for (let i = 0; i < n; i += stride) {
    h = Math.imul(h ^ u[i], 0x01000193);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ n, 0x5bd1e995);
  h ^= h >>> 15;
  return h >>> 0;
}

/** SHA-256 of the raw file bytes as lowercase hex. */
export async function hashBytes(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', buf);
  const b = new Uint8Array(d);
  let s = '';
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0');
  return s;
}
