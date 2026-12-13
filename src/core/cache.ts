// Audio + chart cache with LRU eviction (max 500 MB of audio).
import type { Chart } from '../chart/types';
import { dbDel, dbGet, dbSet } from './db';

const MAX_BYTES = 500 * 1024 * 1024;
interface AudioMeta { key: string; size: number; used: number }

async function index(): Promise<AudioMeta[]> { return (await dbGet<AudioMeta[]>('meta', 'audio-lru')) ?? []; }
async function saveIndex(l: AudioMeta[]) { await dbSet('meta', 'audio-lru', l); }

export async function getAudio(key: string): Promise<ArrayBuffer | undefined> {
  const buf = await dbGet<ArrayBuffer>('audio', key);
  if (buf) {
    const l = await index();
    const m = l.find((x) => x.key === key);
    if (m) { m.used = Date.now(); await saveIndex(l); }
  }
  return buf;
}

export async function putAudio(key: string, buf: ArrayBuffer): Promise<void> {
  let l = (await index()).filter((x) => x.key !== key);
  l.push({ key, size: buf.byteLength, used: Date.now() });
  l.sort((a, b) => b.used - a.used);
  let total = 0;
  const keep: AudioMeta[] = [];
  for (const m of l) {
    total += m.size;
    if (total > MAX_BYTES && m.key !== key) { await dbDel('audio', m.key); await dbDel('charts', m.key); } else keep.push(m);
  }
  l = keep;
  await dbSet('audio', key, buf);
  await saveIndex(l);
}

export async function hasAudio(key: string): Promise<boolean> { return (await index()).some((x) => x.key === key); }
export const getChart = (key: string) => dbGet<Chart>('charts', key);
export const putChart = (key: string, c: Chart) => dbSet('charts', key, c);
export async function cacheBytes(): Promise<number> { return (await index()).reduce((a, m) => a + m.size, 0); }
