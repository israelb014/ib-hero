// Score model for the built-in songs. Everything is in beats (quarter notes) from the
// first beat of the music (beat 0 = bar 1, beat 1). Negative beats are the count-in.
// No Tone.js here: this file is shared by the chart builder and the render page.

export type DrumKind = 'kick' | 'snare' | 'hat' | 'ohat' | 'crash' | 'ride' | 'tomH' | 'tomL' | 'stick';

export interface DrumHit { b: number; k: DrumKind; v: number }
/** Lead guitar note. `bend` = semitones bent up into the note from below. */
export interface LeadNote { b: number; d: number; m: number; v: number; bend?: number }
export interface BassNote { b: number; d: number; m: number; v: number }
/** Power-chord shapes: 5 = root+5th+octave, 6 / 7 = root + 6th / b7 (boogie), 1 = single root. */
export type ChordShape = '5' | '6' | '7' | '1';
export interface GuitarHit { b: number; d: number; root: number; shape: ChordShape; mute: boolean; accent: boolean; v: number }
/** Chord timeline (pc = pitch class of the root, -1 = no chord). */
export interface ChordSpan { b: number; d: number; pc: number }
export interface Section { name: 'intro' | 'verse' | 'chorus' | 'solo' | 'outro'; start: number; beats: number }

export interface SongSound {
  /** distortion amount of the rhythm guitars (0..1) */
  drive: number;
  /** lead synth brightness: low-pass cutoff of the lead cabinet (Hz) */
  leadCut: number;
  /** relative lead level (linear, ~1) */
  leadLevel: number;
}

export interface SongDef {
  id: string;
  bpm: number;
  /** shuffle feel: grids are 12 triplet slots per bar instead of 16 sixteenths */
  swing: boolean;
  /** silence before the count-in (s) */
  pre: number;
  /** count-in beats (stick clicks) */
  countIn: number;
  /** ring-out after the last bar (s) */
  tail: number;
  totalBeats: number;
  sections: Section[];
  chords: ChordSpan[];
  drums: DrumHit[];
  bass: BassNote[];
  guitar: GuitarHit[];
  lead: LeadNote[];
  sound: SongSound;
}

export const SAMPLE_RATE = 44100;

export interface SongTiming {
  spb: number;       // seconds per beat
  offset: number;    // time of the first count-in beat (chart "beat 1")
  t0: number;        // time of music beat 0
  musicEnd: number;  // time of the end of the last bar
  samples: number;   // exact audio length in samples
  duration: number;  // exact audio length (s)
}

export function songTiming(s: SongDef): SongTiming {
  const spb = 60 / s.bpm;
  const offset = s.pre;
  const t0 = s.pre + s.countIn * spb;
  const musicEnd = t0 + s.totalBeats * spb;
  const samples = Math.round((musicEnd + s.tail) * SAMPLE_RATE);
  return { spb, offset, t0, musicEnd, samples, duration: samples / SAMPLE_RATE };
}

/** Absolute time (s) of a score beat. */
export function beatTime(s: SongDef, b: number): number {
  const tm = songTiming(s);
  return tm.t0 + b * tm.spb;
}
