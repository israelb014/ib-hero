import type { Difficulty } from '../chart/types';
import type { Loaded } from '../core/loader';
import type { SongRef } from '../sources/types';
import type { ScoreSummary } from '../game/scoring';

export type Mode = 'arcade' | 'guitar';
export const sel: {
  ref: SongRef | null;
  loaded: Loaded | null;
  diff: Difficulty;
  mode: Mode;
  result: (ScoreSummary & { newBest: boolean; xp: number }) | null;
  wantMode: Mode;           // set by "מצב גיטרה אמיתית" before choosing a song
} = { ref: null, loaded: null, diff: 'medium', mode: 'arcade', result: null, wantMode: 'arcade' };

export const DIFF_NAMES: Record<Difficulty, string> = { easy: 'קל', medium: 'בינוני', hard: 'קשה', champion: 'אלוף' };
export const DIFF_DESC: Record<Difficulty, string> = {
  easy: '3 מסלולים, קצב נינוח',
  medium: '4 מסלולים, יותר תווים',
  hard: '5 מסלולים ואקורדים',
  champion: '5 מסלולים, צפוף ומהיר',
};
