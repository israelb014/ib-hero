// Built-in "שירי הבית": original songs composed in code (src/songs/<id>.ts), rendered offline to
// public/songs/<id>.ogg with hand-authored charts public/songs/<id>.chart.json
// (regenerate: node scripts/render-songs.mjs). Paths are relative to import.meta.env.BASE_URL.
// Keep this file free of Tone.js and of the score data: it ships in the main bundle.

export type CoverMotif = 'bolt' | 'flame' | 'road' | 'star' | 'skull';

export interface BuiltinSong {
  id: string;
  title: string;
  artist: string;
  genre: string;
  bpm: number;
  /** exact audio length (s) */
  duration: number;
  audio: string;
  chart: string;
  cover: { from: string; to: string; motif: CoverMotif };
}

const song = (id: string, title: string, genre: string, bpm: number, duration: number, cover: BuiltinSong['cover']): BuiltinSong => ({
  id, title, artist: 'IB Hero', genre, bpm, duration, audio: `songs/${id}.ogg`, chart: `songs/${id}.chart.json`, cover,
});

export const BUILTIN_SONGS: BuiltinSong[] = [
  song('dust-road', 'דרך האבק', 'בלוז רוק', 92, 178.283, { from: '#b45309', to: '#3f1d0b', motif: 'road' }),
  song('night-shift', 'משמרת לילה', 'רוק', 118, 160.11, { from: '#4338ca', to: '#0f172a', motif: 'bolt' }),
  song('asphalt', 'אספלט בוער', 'הארד רוק', 132, 158.045, { from: '#ef4444', to: '#431407', motif: 'flame' }),
  song('summer-jump', 'קפיצת קיץ', 'פאנק', 150, 165.1, { from: '#facc15', to: '#db2777', motif: 'star' }),
  song('iron-gallop', 'דהרת ברזל', 'מטאל', 170, 157.382, { from: '#64748b', to: '#020617', motif: 'skull' }),
];
