import { describe, expect, it } from 'vitest';
import { GOOD_WINDOW, judge, multiplierFor, PERFECT_WINDOW, Scorer, gradeFor, starsFor, STAR_DURATION } from '../src/game/scoring';
import type { DiffChart, Note } from '../src/chart/types';

const note = (t: number, lane: number, extra: Partial<Note> = {}): Note => ({ t, lane, dur: 0, pc: 0, str: 0, fret: 0, ...extra });
const chart = (notes: Note[], phrases = [] as DiffChart['phrases']): DiffChart => ({ lanes: 5, notes, phrases });

describe('timing windows', () => {
  it('judges by absolute offset', () => {
    expect(judge(0)).toBe('perfect');
    expect(judge(PERFECT_WINDOW)).toBe('perfect');
    expect(judge(-0.044)).toBe('perfect');
    expect(judge(0.046)).toBe('good');
    expect(judge(-GOOD_WINDOW)).toBe('good');
    expect(judge(0.091)).toBe('miss');
  });
  it('multiplier steps every 10', () => {
    expect([0, 9, 10, 19, 20, 30, 99].map(multiplierFor)).toEqual([1, 1, 2, 2, 3, 4, 4]);
  });
  it('grades and stars', () => {
    expect(gradeFor(100)).toBe('S');
    expect(gradeFor(90)).toBe('A');
    expect(gradeFor(10)).toBe('D');
    expect(starsFor(0, 10)).toBe(1);
    expect(starsFor(10 * 50 * 4, 10)).toBe(5);
  });
});

describe('Scorer', () => {
  it('perfect run gives S, combo and multiplier', () => {
    const notes = Array.from({ length: 40 }, (_, i) => note(1 + i * 0.25, i % 5));
    const s = new Scorer(chart(notes), true);
    for (const n of notes) { s.update(n.t); expect(s.press(n.lane, n.t + 0.01)).toBeGreaterThanOrEqual(0); }
    s.update(100);
    const r = s.summary();
    expect(r.hits).toBe(40);
    expect(r.maxCombo).toBe(40);
    expect(r.grade).toBe('S');
    // 9*1 + 10*2 + 10*3 + 11*4 = 103 notes worth of points (combo counted after increment)
    expect(r.score).toBe(50 * (9 * 1 + 10 * 2 + 10 * 3 + 11 * 4));
  });
  it('miss resets combo, wrong lane is an overstrum', () => {
    let over = 0;
    const s = new Scorer(chart([note(1, 0), note(2, 1), note(3, 2)]), false, { onOverstrum: () => over++ });
    s.press(0, 1);
    expect(s.press(3, 2)).toBe(-1);
    expect(over).toBe(1);
    s.update(2.2);
    expect(s.combo).toBe(0);
    expect(s.misses).toBe(1);
    s.press(2, 3.08);
    expect(s.st[2].judgement).toBe('good');
  });
  it('fails only when allowed', () => {
    const notes = Array.from({ length: 30 }, (_, i) => note(1 + i * 0.3, 0));
    let failed = 0;
    const s = new Scorer(chart(notes), true, { onFail: () => failed++ });
    s.update(100);
    expect(failed).toBe(1);
    const s2 = new Scorer(chart(notes), false);
    s2.update(100);
    expect(s2.failed).toBe(false);
  });
  it('star phrase fills meter, activation doubles multiplier for 8 s', () => {
    const notes = [note(1, 0, { star: true }), note(1.5, 1, { star: true }), note(2, 2, { star: true }), note(2.5, 3, { star: true })];
    const s = new Scorer(chart(notes, [{ start: 1, end: 2 }, { start: 2.5, end: 2.5 }]), false);
    for (const n of notes) s.press(n.lane, n.t);
    expect(s.star).toBeCloseTo(0.5);
    expect(s.activateStar(3)).toBe(true);
    expect(s.starActive(3 + STAR_DURATION - 0.1)).toBe(true);
    expect(s.starActive(3 + STAR_DURATION + 0.1)).toBe(false);
  });
  it('sustains accrue points while held', () => {
    const s = new Scorer(chart([note(1, 0, { dur: 2 })]), false);
    s.press(0, 1);
    for (let t = 1; t <= 3.01; t += 0.1) s.update(t);
    expect(s.st[0].sustainDone).toBeCloseTo(2, 1);
    expect(s.score).toBeGreaterThan(50 + 40);
  });
  it('guitar pitch match', () => {
    const s = new Scorer(chart([note(1, 0, { pc: 4 })]), false);
    expect(s.pressPitch(5, 1)).toBe(-1);
    expect(s.pressPitch(4, 1.02)).toBe(0);
  });
});
