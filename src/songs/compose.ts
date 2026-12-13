// Tiny composition DSL used by the song files. Builds a SongDef from sections.
//
// Melody:  bars separated by '|', tokens 'NOTE:DUR' (DUR in beats, '1/3' allowed), 'r:DUR' = rest,
//          '^NOTE' = bend a whole step up into the note. Every bar must add up to exactly 4 beats.
// Chords:  'E:16 A:8' = root pitch class and length in beats (power chords), 'N' = no chord.
// Grids:   one string per bar, 16 slots (straight) or 12 slots (shuffle). '-' sustains the
//          previous hit, '.' is silence.
//   guitar: x = power chord, X = accented chord (stab), 6 / 7 = root+6th / root+b7 (boogie), m = palm mute
//   bass:   x = root, o = octave, 5 / 6 / 7 / 3 / b = 5th / 6th / b7 / 3rd / b3
//   drums:  per voice (k s h o c r t T); x = hit, X = accent, g = ghost
import type { BassNote, ChordShape, ChordSpan, DrumHit, DrumKind, GuitarHit, LeadNote, Section, SongDef, SongSound } from './types';

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function pcOf(name: string): number {
  const m = /^([A-G])([#b]?)$/.exec(name);
  if (!m) throw new Error(`bad chord root ${name}`);
  return (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
}

export function noteMidi(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

export function parseDur(s: string): number {
  if (s.includes('/')) { const [a, b] = s.split('/'); return Number(a) / Number(b); }
  const v = Number(s);
  if (!(v > 0)) throw new Error(`bad duration ${s}`);
  return v;
}

export function melody(src: string, start: number): { notes: LeadNote[]; beats: number } {
  const bars = src.split('|').map((s) => s.trim()).filter(Boolean);
  const notes: LeadNote[] = [];
  bars.forEach((bar, i) => {
    let sum = 0;
    for (const tok of bar.split(/\s+/)) {
      const [p, ds] = tok.split(':');
      const d = parseDur(ds);
      if (p !== 'r') {
        let name = p;
        let bend = 0;
        if (name.startsWith('^')) { bend = 2; name = name.slice(1); }
        notes.push({ b: start + i * 4 + sum, d, m: noteMidi(name), v: 0.9, ...(bend ? { bend } : {}) });
      }
      sum += d;
    }
    if (Math.abs(sum - 4) > 1e-6) throw new Error(`melody bar ${i + 1} has ${sum} beats: "${bar}"`);
  });
  return { notes, beats: bars.length * 4 };
}

/** Walk a one-bar grid string, calling back each hit with its beat, length and character. */
function grid(pat: string, barStart: number, cb: (b: number, d: number, c: string) => void) {
  const p = pat.replace(/\s+/g, '');
  const n = p.length;
  if (n !== 16 && n !== 12 && n !== 8) throw new Error(`grid must have 8/12/16 slots: "${pat}"`);
  const step = 4 / n;
  for (let i = 0; i < n; i++) {
    const c = p[i];
    if (c === '.' || c === '-') continue;
    let j = i + 1;
    while (j < n && p[j] === '-') j++;
    cb(barStart + i * step, (j - i) * step, c);
  }
}

export type DrumPattern = Partial<Record<'k' | 's' | 'h' | 'o' | 'c' | 'r' | 't' | 'T', string>>;
const DRUM_KEY: Record<string, DrumKind> = { k: 'kick', s: 'snare', h: 'hat', o: 'ohat', c: 'crash', r: 'ride', t: 'tomH', T: 'tomL' };

/** Guitar root in E2..D#3, bass root in E1..D#2. */
const guitarRoot = (pc: number) => 40 + ((pc - 4 + 12) % 12);
const bassRoot = (pc: number) => 28 + ((pc - 4 + 12) % 12);

export class SectionCtx {
  prog: ChordSpan[] = [];
  constructor(readonly sb: SongBuilder, readonly start: number, readonly bars: number) {}
  get beats() { return this.bars * 4; }

  chords(src: string) {
    const toks = src.trim().split(/\s+/).map((t) => {
      const [n, d] = t.split(':');
      return { pc: n === 'N' ? -1 : pcOf(n), d: parseDur(d) };
    });
    let b = 0;
    for (let i = 0; b < this.beats - 1e-9; i++) {
      const tk = toks[i % toks.length];
      const d = Math.min(tk.d, this.beats - b);
      this.prog.push({ b: this.start + b, d, pc: tk.pc });
      b += d;
    }
    this.sb.chords.push(...this.prog);
    return this;
  }

  pcAt(b: number): number {
    for (const c of this.prog) if (b >= c.b - 1e-6 && b < c.b + c.d - 1e-6) return c.pc;
    throw new Error(`no chord at beat ${b}`);
  }

  guitar(pats: string | string[]) {
    const list = Array.isArray(pats) ? pats : [pats];
    for (let bar = 0; bar < this.bars; bar++) {
      grid(list[bar % list.length], this.start + bar * 4, (b, d, c) => {
        const pc = this.pcAt(b);
        if (pc < 0) return;
        const shape: ChordShape = c === '6' ? '6' : c === '7' ? '7' : c === 'n' ? '1' : '5';
        this.sb.guitar.push({ b, d, root: guitarRoot(pc), shape, mute: c === 'm' || c === 'n', accent: c === 'X', v: c === 'X' ? 1 : c === 'm' ? 0.75 : 0.85 });
      });
    }
    return this;
  }

  bass(pats: string | string[]) {
    const list = Array.isArray(pats) ? pats : [pats];
    const iv: Record<string, number> = { x: 0, X: 0, o: 12, '5': 7, '6': 9, '7': 10, '3': 4, b: 3 };
    for (let bar = 0; bar < this.bars; bar++) {
      grid(list[bar % list.length], this.start + bar * 4, (b, d, c) => {
        const pc = this.pcAt(b);
        if (pc < 0) return;
        if (!(c in iv)) throw new Error(`bad bass char ${c}`);
        this.sb.bass.push({ b, d, m: bassRoot(pc) + iv[c], v: c === 'X' ? 1 : 0.85 });
      });
    }
    return this;
  }

  drums(pats: DrumPattern | DrumPattern[], opt: { fill?: DrumPattern; crash?: boolean; crashEvery?: number } = {}) {
    const list = Array.isArray(pats) ? pats : [pats];
    for (let bar = 0; bar < this.bars; bar++) {
      const p = opt.fill && bar === this.bars - 1 && this.bars > 1 ? opt.fill : list[bar % list.length];
      const bs = this.start + bar * 4;
      for (const [key, pat] of Object.entries(p)) {
        if (!pat) continue;
        grid(pat, bs, (b, _d, c) => this.sb.drums.push({ b, k: DRUM_KEY[key], v: c === 'X' ? 1 : c === 'g' ? 0.35 : 0.8 }));
      }
      const crashHere = (bar === 0 && opt.crash !== false) || (!!opt.crashEvery && bar > 0 && bar % opt.crashEvery === 0);
      if (crashHere) {
        this.sb.drums.push({ b: bs, k: 'crash', v: 1 });
        this.sb.drums.push({ b: bs, k: 'kick', v: 1 });
      }
    }
    return this;
  }

  lead(src: string, barOffset = 0) {
    const { notes, beats } = melody(src, this.start + barOffset * 4);
    if (barOffset * 4 + beats > this.beats + 1e-6) throw new Error(`lead overflows section at beat ${this.start}`);
    this.sb.lead.push(...notes);
    return this;
  }
}

export class SongBuilder {
  beat = 0;
  sections: Section[] = [];
  chords: ChordSpan[] = [];
  drums: DrumHit[] = [];
  bass: BassNote[] = [];
  guitar: GuitarHit[] = [];
  lead: LeadNote[] = [];
  constructor(readonly bpm: number, readonly swing = false) {}

  section(name: Section['name'], bars: number, fn: (c: SectionCtx) => void) {
    const ctx = new SectionCtx(this, this.beat, bars);
    fn(ctx);
    this.sections.push({ name, start: this.beat, beats: bars * 4 });
    this.beat += bars * 4;
    return this;
  }

  build(id: string, sound: SongSound, opt: { pre?: number; countIn?: number; tail?: number } = {}): SongDef {
    const pre = opt.pre ?? 0.5, countIn = opt.countIn ?? 4, tail = opt.tail ?? 3;
    const total = this.beat;
    const drums: DrumHit[] = [];
    for (let i = 0; i < countIn; i++) drums.push({ b: i - countIn, k: 'stick', v: i === 0 ? 1 : 0.8 });
    // de-duplicate drum hits (same voice, same time): keep the loudest
    const seen = new Map<string, DrumHit>();
    for (const h of this.drums) {
      const key = `${h.k}@${h.b.toFixed(4)}`;
      const o = seen.get(key);
      if (!o || o.v < h.v) seen.set(key, h);
    }
    drums.push(...seen.values());
    const byB = <T extends { b: number }>(a: T[]) => a.sort((x, y) => x.b - y.b);
    // let the final notes ring into the tail (the master fades them out)
    const ring = (tail * 0.9 * this.bpm) / 60;
    const ext = <T extends { b: number; d: number }>(a: T[]) => a.map((e) => (e.b + e.d >= total - 1e-6 ? { ...e, d: e.d + ring } : e));
    for (const n of this.lead) if (n.b < 0 || n.b + n.d > total + 1e-6) throw new Error(`${id}: lead note outside song at ${n.b}`);
    return {
      id, bpm: this.bpm, swing: this.swing, pre, countIn, tail, totalBeats: total,
      sections: this.sections, chords: this.chords,
      drums: byB(drums), bass: byB(ext(this.bass)), guitar: byB(ext(this.guitar)), lead: byB(ext(this.lead)),
      sound,
    };
  }
}
