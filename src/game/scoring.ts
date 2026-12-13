// Pure scoring / judging rules shared by arcade and guitar modes. No DOM, no audio.
import type { DiffChart, Note } from '../chart/types';

export const PERFECT_WINDOW = 0.045;
export const GOOD_WINDOW = 0.09;
export const NOTE_POINTS = 50;
export const SUSTAIN_POINTS_PER_SEC = 25;
export const STAR_DURATION = 8;
export const STAR_GAIN = 0.25;     // per completed phrase
export const STAR_MIN = 0.5;       // meter needed to activate
export const STAR_COST = 0.5;

export type Judgement = 'perfect' | 'good' | 'miss';

export function judge(delta: number): Judgement {
  const d = Math.abs(delta);
  if (d <= PERFECT_WINDOW) return 'perfect';
  if (d <= GOOD_WINDOW) return 'good';
  return 'miss';
}

export function multiplierFor(combo: number): number {
  return Math.min(4, 1 + Math.floor(combo / 10));
}

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';
export function gradeFor(percent: number): Grade {
  if (percent >= 95) return 'S';
  if (percent >= 85) return 'A';
  if (percent >= 70) return 'B';
  if (percent >= 50) return 'C';
  return 'D';
}

/** 1..5 stars from score relative to the un-multiplied base score. */
export function starsFor(score: number, noteCount: number): number {
  const base = Math.max(1, noteCount * NOTE_POINTS);
  const r = score / base;
  if (r >= 3.4) return 5;
  if (r >= 2.8) return 4;
  if (r >= 2.0) return 3;
  if (r >= 1.0) return 2;
  return 1;
}

export interface NoteState {
  hit: boolean;
  missed: boolean;
  judgement?: Judgement;
  holding: boolean;      // sustain currently held
  sustainDone: number;   // seconds of sustain credited
}

export interface GameEvents {
  onHit?(i: number, n: Note, j: Judgement, delta: number): void;
  onMiss?(i: number, n: Note): void;
  onOverstrum?(lane: number): void;
  onPhrase?(ok: boolean): void;
  onFail?(): void;
  onStarStart?(): void;
  onStarEnd?(): void;
}

export interface ScoreSummary {
  score: number;
  maxCombo: number;
  hits: number;
  total: number;
  perfects: number;
  goods: number;
  misses: number;
  percent: number;   // notes hit / total * 100
  accuracy: number;  // timing quality: perfect = 1, good = 0.6, over hit notes, * 100
  grade: Grade;
  stars: number;
  failed: boolean;
}

/**
 * Game state machine. Call press/release with song time (s, already latency-corrected),
 * and update(now) every frame to expire missed notes and accrue sustains.
 */
export class Scorer {
  readonly notes: Note[];
  readonly st: NoteState[];
  score = 0;
  combo = 0;
  maxCombo = 0;
  perfects = 0;
  goods = 0;
  misses = 0;
  star = 0;              // meter 0..1
  starUntil = -1;        // song time when star power ends
  crowd = 0.6;           // fail meter 0..1
  failed = false;
  private next = 0;      // first note index not yet resolved
  private phraseOf: number[];
  private phraseBroken: boolean[];
  private phraseLeft: number[];
  private held = new Set<number>();
  private lastSustainT = 0;

  constructor(public chart: DiffChart, public canFail: boolean, public ev: GameEvents = {}) {
    this.notes = chart.notes;
    this.st = this.notes.map(() => ({ hit: false, missed: false, holding: false, sustainDone: 0 }));
    this.phraseOf = this.notes.map((n) => (n.star ? chart.phrases.findIndex((p) => n.t >= p.start - 1e-6 && n.t <= p.end + 1e-6) : -1));
    this.phraseBroken = chart.phrases.map(() => false);
    this.phraseLeft = chart.phrases.map((_, pi) => this.phraseOf.filter((x) => x === pi).length);
  }

  get multiplier(): number { return multiplierFor(this.combo) * (this.starActive(this.lastSustainT) ? 2 : 1); }
  starActive(now: number): boolean { return now < this.starUntil; }

  activateStar(now: number): boolean {
    if (this.star < STAR_MIN - 1e-9 || this.starActive(now)) return false;
    this.star = Math.max(0, this.star - STAR_COST);
    this.starUntil = now + STAR_DURATION;
    this.ev.onStarStart?.();
    return true;
  }

  /** Lane pressed at song time t. Returns index of note hit or -1. */
  press(lane: number, t: number): number {
    let best = -1;
    let bestD = Infinity;
    for (let i = this.next; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.t - t > GOOD_WINDOW) break;
      if (n.lane !== lane || this.st[i].hit || this.st[i].missed) continue;
      const d = Math.abs(n.t - t);
      if (d <= GOOD_WINDOW && d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) { this.ev.onOverstrum?.(lane); return -1; }
    this.hitNote(best, t);
    return best;
  }

  /** Guitar mode: any unresolved note in window whose pitch class matches. */
  pressPitch(pc: number, t: number): number {
    for (let i = this.next; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.t - t > GOOD_WINDOW) break;
      if (this.st[i].hit || this.st[i].missed || n.pc !== pc) continue;
      if (Math.abs(n.t - t) <= GOOD_WINDOW) { this.hitNote(i, t); return i; }
    }
    return -1;
  }

  release(lane: number, _t: number): void {
    for (const i of [...this.held]) {
      if (this.notes[i].lane === lane) { this.st[i].holding = false; this.held.delete(i); }
    }
  }

  private hitNote(i: number, t: number): void {
    const n = this.notes[i];
    const s = this.st[i];
    const j = judge(t - n.t);
    s.hit = true;
    s.judgement = j;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    if (j === 'perfect') this.perfects++; else this.goods++;
    const mult = multiplierFor(this.combo) * (this.starActive(t) ? 2 : 1);
    this.score += NOTE_POINTS * mult;
    this.crowd = Math.min(1, this.crowd + 0.025);
    if (n.dur > 0) { s.holding = true; this.held.add(i); }
    this.resolvePhrase(i, true);
    this.ev.onHit?.(i, n, j, t - n.t);
  }

  private missNote(i: number): void {
    const s = this.st[i];
    s.missed = true;
    s.judgement = 'miss';
    this.misses++;
    this.combo = 0;
    this.crowd = Math.max(0, this.crowd - 0.04);
    this.resolvePhrase(i, false);
    this.ev.onMiss?.(i, this.notes[i]);
    if (this.canFail && this.crowd <= 0 && !this.failed) { this.failed = true; this.ev.onFail?.(); }
  }

  private resolvePhrase(i: number, ok: boolean): void {
    const p = this.phraseOf[i];
    if (p < 0) return;
    if (!ok) this.phraseBroken[p] = true;
    this.phraseLeft[p]--;
    if (this.phraseLeft[p] === 0) {
      const good = !this.phraseBroken[p];
      if (good) this.star = Math.min(1, this.star + STAR_GAIN);
      this.ev.onPhrase?.(good);
    }
  }

  update(now: number): void {
    while (this.next < this.notes.length) {
      const i = this.next;
      const s = this.st[i];
      if (s.hit || s.missed) { this.next++; continue; }
      if (now - this.notes[i].t > GOOD_WINDOW) { this.missNote(i); this.next++; continue; }
      break;
    }
    // missed notes behind `next` that were skipped due to ordering (chords): sweep a few ahead
    for (let i = this.next; i < Math.min(this.notes.length, this.next + 8); i++) {
      const s = this.st[i];
      if (!s.hit && !s.missed && now - this.notes[i].t > GOOD_WINDOW) this.missNote(i);
    }
    const dt = Math.max(0, now - this.lastSustainT);
    for (const i of this.held) {
      const n = this.notes[i];
      const s = this.st[i];
      const end = n.t + n.dur;
      const from = Math.max(n.t, now - dt);
      const to = Math.min(end, now);
      if (to > from) {
        s.sustainDone += to - from;
        this.score += Math.round((to - from) * SUSTAIN_POINTS_PER_SEC * multiplierFor(this.combo) * (this.starActive(now) ? 2 : 1) * 100) / 100;
      }
      if (now >= end) { s.holding = false; this.held.delete(i); }
    }
    if (this.starUntil > 0 && now >= this.starUntil && this.lastSustainT < this.starUntil) this.ev.onStarEnd?.();
    this.lastSustainT = now;
  }

  get done(): boolean { return this.next >= this.notes.length && this.held.size === 0; }

  summary(): ScoreSummary {
    const total = this.notes.length;
    const hits = this.perfects + this.goods;
    const percent = total ? (hits / total) * 100 : 0;
    const accuracy = hits ? ((this.perfects + this.goods * 0.6) / hits) * 100 : 0;
    const score = Math.round(this.score);
    return {
      score, maxCombo: this.maxCombo, hits, total, perfects: this.perfects, goods: this.goods, misses: this.misses,
      percent, accuracy, grade: this.failed ? 'D' : gradeFor(percent), stars: this.failed ? 1 : starsFor(score, total), failed: this.failed,
    };
  }
}
