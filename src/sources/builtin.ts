import { BUILTIN_SONGS } from '../songs/index';
import type { SongRef } from './types';

export type BuiltinRef = SongRef & { chartUrl: string; motif: string; from: string; to: string; bpm: number };

export function builtinRefs(): BuiltinRef[] {
  return BUILTIN_SONGS.map((s) => ({
    key: `b:${s.id}`, source: 'builtin', title: s.title, artist: s.artist, duration: s.duration, genre: s.genre,
    audioUrl: s.audio, chartUrl: s.chart, motif: s.cover.motif, from: s.cover.from, to: s.cover.to, bpm: s.bpm,
    license: { label: 'מקורי', url: '' },
  }));
}
