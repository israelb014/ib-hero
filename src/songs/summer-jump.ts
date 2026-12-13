// "קפיצת קיץ" - punk-pop in D major, 150 BPM.
import { SongBuilder, type DrumPattern } from './compose';

const D_VERSE: DrumPattern = { k: 'x.......x.x.....', s: '....X.......X...', h: 'X.x.X.x.X.x.X.x.' };
const D_CHORUS: DrumPattern = { k: 'x.x...x.x.x...x.', s: '....X.......X...', r: 'X.x.X.x.X.x.X.x.' };
const D_FILL: DrumPattern = { k: 'x.......x.......', s: '....x...xxxxXXXX' };
const END: DrumPattern = { k: 'X...............', c: 'X...............' };

const HOOK = `
  F#5:.5 F#5:.5 E5:.5 D5:.5 E5:1 A4:1 |
  C#5:.5 D5:.5 E5:.5 F#5:.5 E5:2 |
  D5:.5 D5:.5 B4:.5 A4:.5 B4:1 D5:1 |`;
const INTRO = `${HOOK}
  E5:.5 F#5:.5 E5:.5 C#5:.5 A4:2 | ${HOOK}
  E5:.5 F#5:.5 A5:.5 B5:.5 A5:2`;

const VERSE = `
  r:.5 A4:.5 D5:.5 D5:.5 F#5:1 E5:1 |
  C#5:1 A4:1 r:2 |
  r:.5 B4:.5 D5:.5 F#5:.5 F#5:1 E5:1 |
  D5:1 B4:3 |
  r:.5 A4:.5 D5:.5 E5:.5 F#5:1 A5:1 |
  E5:2 C#5:1 A4:1 |
  B4:.5 D5:.5 F#5:.5 B5:.5 A5:1 F#5:1 |
  G5:2 F#5:1 E5:1`;

const CHORUS = `
  D5:.5 G5:1 G5:.5 F#5:1 E5:1 |
  E5:.5 A5:1 A5:.5 G5:1 F#5:1 |
  F#5:1.5 E5:.5 D5:1 A4:1 |
  B4:.5 D5:.5 F#5:1 ^F#5:2 |
  D5:.5 G5:1 G5:.5 F#5:1 E5:1 |
  E5:.5 A5:1 A5:.5 B5:1 C#6:1 |
  D6:4 |
  r:1 A5:.5 F#5:.5 E5:.5 D5:.5 E5:1`;

const SOLO = `
  F#5:.25 E5:.25 D5:.25 B4:.25 D5:.25 E5:.25 F#5:.25 A5:.25 B5:2 |
  G5:.5 B5:.5 D6:.5 B5:.5 G5:1 D5:1 |
  A5:.25 F#5:.25 D5:.25 F#5:.25 A5:.25 F#5:.25 D5:.25 F#5:.25 A5:.5 B5:.5 A5:1 |
  C#6:.5 B5:.5 A5:.5 E5:.5 ^A5:2 |
  B5:.25 A5:.25 F#5:.25 D5:.25 B5:.25 A5:.25 F#5:.25 D5:.25 F#5:2 |
  G5:.5 A5:.5 B5:.5 D6:.5 E6:2 |
  C#6:.25 E6:.25 C#6:.25 A5:.25 C#6:.25 E6:.25 C#6:.25 A5:.25 E6:2 |
  ^E6:3 r:1`;

const OUTRO = `${HOOK}
  D5:4`;

const PUNK = 'x-x-x-x-x-x-x-x-';

function build() {
  const s = new SongBuilder(150);
  const verse = () => s.section('verse', 16, (c) => c.chords('D:4 A:4 B:4 G:4')
    .guitar(['m-m-m-m-m-m-m-m-', 'm-m-m-m-m-m-m-m-', 'm-m-m-m-m-m-m-m-', 'm-m-m-m-x---X---'])
    .bass('x-x-x-x-x-x-x-x-').drums(D_VERSE, { fill: D_FILL }).lead(VERSE, 0).lead(VERSE, 8));
  const chorus = () => s.section('chorus', 16, (c) => c.chords('G:4 A:4 D:4 B:4 G:4 A:4 D:8')
    .guitar(['X-x-x-x-x-x-x-x-', PUNK]).bass('x-x-x-x-o-x-x-x-')
    .drums(D_CHORUS, { fill: D_FILL, crashEvery: 4 }).lead(CHORUS, 0).lead(CHORUS, 8));
  s.section('intro', 8, (c) => c.chords('D:4 A:4 G:4 A:4').guitar(['X-x-x-x-x-x-x-x-', PUNK, PUNK, PUNK])
    .bass('x-x-x-x-x-x-x-x-').drums(D_CHORUS, { fill: D_FILL, crashEvery: 4 }).lead(INTRO));
  verse();
  chorus();
  verse();
  chorus();
  s.section('solo', 8, (c) => c.chords('B:4 G:4 D:4 A:4 B:4 G:4 A:8')
    .guitar(['X-x-x-x-x-x-x-x-', PUNK]).bass('x-x-x-x-x-x-x-x-')
    .drums(D_CHORUS, { fill: D_FILL, crashEvery: 4 }).lead(SOLO));
  chorus();
  s.section('outro', 4, (c) => c.chords('D:4 A:4 G:4 D:4')
    .guitar([PUNK, PUNK, PUNK, 'X---------------'])
    .bass(['x-x-x-x-x-x-x-x-', 'x-x-x-x-x-x-x-x-', 'x-x-x-x-x-x-x-x-', 'x---------------'])
    .drums([D_CHORUS, D_CHORUS, D_CHORUS, END]).lead(OUTRO));
  return s.build('summer-jump', { drive: 0.8, leadCut: 6000, leadLevel: 1.05 });
}

export const summerJump = build();
