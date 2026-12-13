// Settings, profile and best scores. Loaded once at startup, saved to IndexedDB on change.
import { dbGet, dbSet } from './db';
import type { Difficulty } from '../chart/types';

export interface Settings {
  audioOffset: number;   // ms: positive = audio reaches the ears later
  videoOffset: number;   // ms: positive = screen shows later
  keys: string[];        // KeyboardEvent.code per lane (5)
  starKey: string;
  pad: number[];         // gamepad button index per lane (5)
  padStar: number;
  padPause: number;
  micId: string;
  musicVol: number;
  sfxVol: number;
  speed: number;         // highway speed multiplier
  noFail: boolean;
  fx: 'high' | 'low';
  guitarReady: boolean;  // tuner + mic check done once
}

export const DEFAULT_SETTINGS: Settings = {
  audioOffset: 0, videoOffset: 0,
  keys: ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'], starKey: 'Space',
  pad: [4, 5, 2, 0, 1], padStar: 3, padPause: 9,
  micId: '', musicVol: 0.9, sfxVol: 0.6, speed: 1, noFail: false,
  fx: /Android|Mobile/i.test(navigator.userAgent) && (navigator.hardwareConcurrency ?? 8) <= 4 ? 'low' : 'high',
  guitarReady: false,
};

export interface Best { score: number; stars: number; percent: number; grade: string; at: number }
export interface Profile { xp: number; played: number; best: Record<string, Best> }
export interface RecentFile { hash: string; name: string; size: number; at: number; duration?: number }

export const settings: Settings = { ...DEFAULT_SETTINGS };
export const profile: Profile = { xp: 0, played: 0, best: {} };
export let recentFiles: RecentFile[] = [];

export async function loadStore(): Promise<void> {
  try {
    const s = await dbGet<Partial<Settings>>('kv', 'settings');
    if (s) Object.assign(settings, s);
    const p = await dbGet<Profile>('kv', 'profile');
    if (p) Object.assign(profile, p);
    recentFiles = (await dbGet<RecentFile[]>('kv', 'recent')) ?? [];
  } catch (e) { console.warn('store load failed', e); }
}

export const saveSettings = () => dbSet('kv', 'settings', { ...settings }).catch(() => undefined);
export const saveProfile = () => dbSet('kv', 'profile', { ...profile }).catch(() => undefined);

export async function addRecentFile(f: RecentFile): Promise<void> {
  recentFiles = [f, ...recentFiles.filter((x) => x.hash !== f.hash)].slice(0, 50);
  await dbSet('kv', 'recent', recentFiles);
}

export const bestKey = (songKey: string, d: Difficulty, mode: 'arcade' | 'guitar' = 'arcade') => `${songKey}|${d}|${mode}`;
export function getBest(songKey: string, d: Difficulty, mode: 'arcade' | 'guitar' = 'arcade'): Best | undefined {
  return profile.best[bestKey(songKey, d, mode)];
}
export function bestOfSong(songKey: string): Best | undefined {
  let b: Best | undefined;
  for (const [k, v] of Object.entries(profile.best)) if (k.startsWith(songKey + '|') && (!b || v.percent > b.percent)) b = v;
  return b;
}

/** Level curve: level n needs 400 * n^1.5 XP in total. */
export function levelInfo(xp = profile.xp): { level: number; into: number; need: number } {
  let level = 1;
  const req = (n: number) => Math.round(400 * Math.pow(n - 1, 1.5));
  while (xp >= req(level + 1)) level++;
  const lo = req(level), hi = req(level + 1);
  return { level, into: xp - lo, need: hi - lo };
}
