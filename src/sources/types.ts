export type SourceId = 'archive' | 'ccmixter' | 'file' | 'builtin';

export interface License { label: string; url: string }

export interface SongRef {
  key: string;            // unique, stable: used for caches and best scores
  source: SourceId;
  title: string;
  artist: string;
  duration?: number;      // seconds
  genre?: string;
  cover?: string;         // image URL (archive/ccmixter) — loaded with <img>, no CORS needed
  license?: License;
  page?: string;          // original page (attribution link)
  audioUrl?: string;
  /** archive.org item that still needs its track list */
  album?: string;
  year?: string;
}
