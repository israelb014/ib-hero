// "אספלט בוער" - driving hard rock in D, 132 BPM.
import { SongBuilder, type DrumPattern } from './compose';

const D_VERSE: DrumPattern = { k: 'x.x...x.x.x.....', s: '....X.......X...', h: 'X.x.X.x.X.x.X.x.' };
const D_CHORUS: DrumPattern = { k: 'x.x...x.x.x...x.', s: '....X.......X...', o: 'x.x.x.x.x.x.x.x.' };
const D_SOLO: DrumPattern = { k: 'x.x...x.x.x...x.', s: '....X.......X...', r: 'X.x.X.x.X.x.X.x.' };
const D_FILL: DrumPattern = { k: 'x.......x.......', s: '....x.g.x.xxXX..', t: '..............x.', T: '...............x' };
const END: DrumPattern = { k: 'X...............', c: 'X...............' };

const RIFF_A = `
  D4:.5 D4:.5 F4:.5 D4:.5 G4:.5 D4:.5 A4:.5 G4:.5 |
  C5:.5 A4:.5 G4:.5 F4:.5 D4:2 |
  C4:.5 E4:.5 G4:.5 C5:.5 B4:.5 G4:.5 E4:1 |`;
const INTRO = `${RIFF_A}
  D4:.5 G4:.5 B4:.5 D5:.5 ^E5:2 | ${RIFF_A}
  D5:.5 C5:.5 B4:.5 A4:.5 G4:2`;

const VERSE = `
  r:1 A4:.5 A4:.5 D5:1 C5:.5 A4:.5 |
  D5:3 r:1 |
  r:1 G4:.5 G4:.5 C5:1 E5:.5 C5:.5 |
  D5:2 B4:1 G4:1 |
  r:.5 F#4:.5 A4:.5 D5:.5 F5:1 E5:.5 D5:.5 |
  D5:1 C5:.5 A4:.5 D5:2 |
  E5:.5 G5:.5 E5:.5 C5:.5 G4:1 C5:1 |
  B4:.5 A4:.5 G4:3`;

const CHORUS = `
  G5:1.5 F#5:.5 D5:1 B4:1 |
  A5:1.5 F#5:.5 D5:2 |
  G5:1 E5:1 C5:.5 D5:.5 E5:1 |
  F#5:3 r:1 |
  G5:1.5 F#5:.5 D5:1 B4:1 |
  A5:1.5 B5:.5 A5:1 F#5:1 |
  E5:.5 F#5:.5 A5:1 C#6:1 A5:1 |
  ^A5:3 r:1`;

const SOLO = `
  D5:.25 F5:.25 G5:.25 A5:.25 C6:.5 A5:.5 G5:.5 F5:.5 D5:1 |
  E5:.5 G5:.5 C6:2 B5:.5 G5:.5 |
  D6:.25 C6:.25 B5:.25 G5:.25 D6:.25 C6:.25 B5:.25 G5:.25 A5:1 B5:1 |
  ^E6:3 C#6:1 |
  D6:.5 A5:.5 F#5:.5 D5:.5 A5:.25 F#5:.25 D5:.25 A4:.25 D5:1 |
  C5:.25 E5:.25 G5:.25 C6:.25 E6:2 D6:.5 C6:.5 |
  B5:.5 G5:.5 D5:.5 G5:.5 B5:.5 C6:.5 D6:1 |
  E6:.25 D6:.25 C#6:.25 A5:.25 E6:.25 D6:.25 C#6:.25 A5:.25 ^E6:2 |
  A5:1 ^A5:1 F5:.5 D5:.5 F5:.5 G5:.5 |
  G5:1 E5:.5 C5:.5 E5:.5 G5:.5 C6:1 |
  B5:.25 A5:.25 G5:.25 F#5:.25 G5:.25 A5:.25 B5:.25 D6:.25 G5:2 |
  A5:.5 C#6:.5 E6:1 C#6:.5 A5:.5 E5:1 |
  D5:.25 E5:.25 F#5:.25 A5:.25 D6:.25 A5:.25 F#5:.25 E5:.25 D5:.25 E5:.25 F#5:.25 A5:.25 D6:1 |
  C6:.5 G5:.5 E5:.5 G5:.5 C6:2 |
  D6:.25 B5:.25 G5:.25 B5:.25 D6:.25 B5:.25 G5:.25 B5:.25 D6:.5 E6:.5 F#6:1 |
  ^E6:3 r:1`;

const OUTRO = `
  D4:.5 D4:.5 F4:.5 D4:.5 G4:.5 D4:.5 A4:.5 G4:.5 |
  C5:.5 A4:.5 G4:.5 F4:.5 D4:2 |
  E4:.5 G4:.5 C5:1 B4:.5 G4:.5 D4:1 |
  D5:4`;

const RIFF_GTR = 'X-m-m-m-x-m-m-m-';

function build() {
  const s = new SongBuilder(132);
  const verse = () => s.section('verse', 16, (c) => c.chords('D:8 C:4 G:4')
    .guitar(['m-m-m-x-m-m-x---', 'm-m-m-x-m-m-X---']).bass('x-x-x-x-x-x-x-x-')
    .drums(D_VERSE, { fill: D_FILL }).lead(VERSE, 0).lead(VERSE, 8));
  const chorus = () => s.section('chorus', 8, (c) => c.chords('G:4 D:4 C:4 D:4 G:4 D:4 A:8')
    .guitar(['X-x-x-x-x-x-x-x-', 'x-x-x-x-x-x-x-x-']).bass('x-x-x-x-x-x-o-x-')
    .drums(D_CHORUS, { fill: D_FILL, crashEvery: 4 }).lead(CHORUS));
  s.section('intro', 8, (c) => c.chords('D:8 C:4 G:4').guitar([RIFF_GTR, 'x-m-m-m-x-m-m-m-'])
    .bass('x-x-x-x-x-x-x-x-').drums(D_VERSE, { fill: D_FILL, crashEvery: 4 }).lead(INTRO));
  verse();
  chorus();
  verse();
  chorus();
  s.section('solo', 16, (c) => c.chords('D:4 C:4 G:4 A:4')
    .guitar(['X-----x-x-----x-', 'x-----x-x-----x-']).bass('x-x-x-x-x-x-o-x-')
    .drums(D_SOLO, { fill: D_FILL, crashEvery: 4 }).lead(SOLO));
  chorus();
  s.section('outro', 4, (c) => c.chords('D:8 C:2 G:2 D:4')
    .guitar([RIFF_GTR, 'x-m-m-m-x-m-m-m-', 'x-------x-------', 'X---------------'])
    .bass(['x-x-x-x-x-x-x-x-', 'x-x-x-x-x-x-x-x-', 'x-------x-------', 'x---------------'])
    .drums([D_VERSE, D_VERSE, D_CHORUS, END]).lead(OUTRO));
  return s.build('asphalt', { drive: 0.85, leadCut: 5600, leadLevel: 1.0 });
}

export const asphalt = build();
