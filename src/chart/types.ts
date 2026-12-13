// Shared chart data model. Times are in seconds from the start of the audio.

export type Difficulty = 'easy' | 'medium' | 'hard' | 'champion';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'champion'];
export const LANES: Record<Difficulty, number> = { easy: 3, medium: 4, hard: 5, champion: 5 };

/** One gem. A chord is several notes with the same `t`. */
export interface Note {
  t: number;          // hit time (s)
  lane: number;       // 0..lanes-1 (0 = leftmost on screen = green)
  dur: number;        // sustain length in seconds, 0 = tap
  star?: boolean;     // part of a "כוח במה" phrase
  /** pitch class 0..11 (C=0) of the dominant tone at this onset (for guitar mode) */
  pc: number;
  /** guitar position: string 0..5 (0 = low E, 5 = high e) and fret 0..5 */
  str: number;
  fret: number;
}

export interface StarPhrase { start: number; end: number }

export interface DiffChart {
  lanes: number;
  notes: Note[];       // sorted by t then lane
  phrases: StarPhrase[];
}

export interface Chart {
  version: number;     // CHART_VERSION used to generate
  bpm: number;
  offset: number;      // time of first beat (s)
  beats: number[];     // beat times (s)
  duration: number;    // song length (s)
  charts: Record<Difficulty, DiffChart>;
}

export const CHART_VERSION = 3;
