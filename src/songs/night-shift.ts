// "משמרת לילה" - mid-tempo minor rock in A minor, 118 BPM, straight eighths.
import { SongBuilder, type DrumPattern } from './compose';

const D_VERSE: DrumPattern = { k: 'x.....x.x.......', s: '....X.......X...', h: 'X.x.X.x.X.x.X.x.' };
const D_CHORUS: DrumPattern = { k: 'x.....x.x.....x.', s: '....X.......X...', r: 'X.x.X.x.X.x.X.x.' };
const D_FILL: DrumPattern = { k: 'x.......x.......', s: '....x...xx..xxXX', t: '..........xx....', T: '..............x.' };
const END: DrumPattern = { k: 'X...............', c: 'X...............' };

const HOOK_A = `
  A4:1 C5:.5 D5:.5 E5:1.5 D5:.5 |
  C5:.5 D5:.5 C5:.5 A4:.5 G4:1 A4:1 |
  F4:.5 A4:.5 C5:1 D5:.5 C5:.5 A4:1 |`;
const INTRO = `${HOOK_A}
  G4:.5 B4:.5 D5:1 ^E5:2 | ${HOOK_A}
  G4:.5 B4:.5 D5:.5 E5:.5 G5:2`;

const VERSE = `
  E4:1 A4:1 B4:.5 C5:1.5 |
  A4:2 r:2 |
  G4:.5 G4:.5 E4:.5 G4:.5 C5:1 B4:1 |
  B4:.5 A4:.5 G4:3 |
  E4:1 A4:1 C5:.5 D5:1.5 |
  C5:2 r:2 |
  E5:.5 D5:.5 C5:.5 G4:.5 C5:1 D5:1 |
  B4:3 r:1`;

const CHORUS = `
  A4:.5 C5:.5 F5:1.5 E5:.5 C5:1 |
  D5:.5 B4:.5 G5:1.5 F5:.5 D5:1 |
  E5:3 C5:.5 D5:.5 |
  E5:1 A5:1 G5:1 E5:1 |
  A4:.5 C5:.5 F5:1.5 E5:.5 C5:1 |
  D5:.5 B4:.5 G5:1.5 A5:.5 B5:1 |
  ^B5:3 G#5:1 |
  E5:2 r:2`;

const SOLO = `
  A5:1 G5:.5 E5:.5 D5:.25 E5:.25 D5:.25 C5:.25 A4:1 |
  C5:.25 D5:.25 E5:.25 F5:.25 A5:1.5 G5:.5 F5:1 |
  E5:.5 G5:.5 C6:1 B5:.5 G5:.5 E5:1 |
  D5:.25 E5:.25 G5:.25 A5:.25 B5:.25 A5:.25 G5:.25 E5:.25 ^D5:2 |
  E5:.25 A5:.25 C6:.25 A5:.25 E5:.25 A5:.25 C6:.25 A5:.25 E6:2 |
  D6:.5 C6:.5 A5:.5 F5:.5 G5:.5 A5:.5 C6:1 |
  B5:.25 G#5:.25 E5:.25 G#5:.25 B5:.25 D6:.25 B5:.25 G#5:.25 ^E6:2 |
  E6:3 r:1`;

const OUTRO = `
  A4:1 C5:.5 D5:.5 E5:1.5 D5:.5 |
  C5:.5 D5:.5 C5:.5 B4:.5 A4:2 |
  F5:2 E5:1 C5:1 |
  A4:4`;

function build() {
  const s = new SongBuilder(118);
  const verse = () => s.section('verse', 16, (c) => c.chords('A:4 F:4 C:4 G:4')
    .guitar(['m-m-m-m-m-m-m-m-', 'm-m-m-m-m-m-m-m-', 'm-m-m-m-m-m-m-m-', 'm-m-m-m-x---x-x-'])
    .bass('x-x-x-x-x-x-x-x-').drums(D_VERSE, { fill: D_FILL }).lead(VERSE, 0).lead(VERSE, 8));
  const chorus = () => s.section('chorus', 8, (c) => c.chords('F:4 G:4 A:8 F:4 G:4 E:8')
    .guitar(['X-------x---x-x-', 'x-------x---x-x-']).bass('x-x-x-x-x-x-x-x-')
    .drums(D_CHORUS, { fill: D_FILL, crashEvery: 4 }).lead(CHORUS));
  s.section('intro', 8, (c) => c.chords('A:8 F:4 G:4')
    .guitar(['X-----x-----x-x-', 'x-----x-----x-x-', 'x-----x-----x-x-', 'x-----x-----x-x-'])
    .bass('x-----x-----x-x-').drums(D_VERSE, { fill: D_FILL, crashEvery: 4 }).lead(INTRO));
  verse();
  chorus();
  verse();
  chorus();
  s.section('solo', 8, (c) => c.chords('A:4 F:4 C:4 G:4 A:4 F:4 E:8')
    .guitar(['X-----x-x-----x-', 'x-----x-x-----x-']).bass('x-x-x-x-x-x-o-x-')
    .drums(D_CHORUS, { fill: D_FILL, crashEvery: 4 }).lead(SOLO));
  chorus();
  s.section('outro', 4, (c) => c.chords('A:8 F:4 A:4')
    .guitar(['x-----x-----x-x-', 'x-----x-----x-x-', 'X-----x-----x-x-', 'X---------------'])
    .bass(['x-----x-----x-x-', 'x-----x-----x-x-', 'x-----x-----x-x-', 'x---------------'])
    .drums([D_VERSE, D_VERSE, D_CHORUS, END]).lead(OUTRO));
  return s.build('night-shift', { drive: 0.8, leadCut: 5200, leadLevel: 1.0 });
}

export const nightShift = build();
