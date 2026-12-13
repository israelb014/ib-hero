// "דהרת ברזל" - fast metal gallop in E minor, 170 BPM.
import { SongBuilder, type DrumPattern } from './compose';

const GALLOP_MUTE = 'm-mmm-mmm-mmm-mm';
const GALLOP_OPEN = 'x-xxx-xxx-xxx-xx';
const BASS_GALLOP = 'x-xxx-xxx-xxx-xx';
const D_VERSE: DrumPattern = { k: 'x.xxx.xxx.xxx.xx', s: '....X.......X...', h: 'X.x.X.x.X.x.X.x.' };
const D_CHORUS: DrumPattern = { k: 'x.x.x.x.x.x.x.x.', s: '....X.......X...', r: 'X.x.X.x.X.x.X.x.' };
const D_FILL: DrumPattern = { k: 'x.x.x.x.x.x.x.x.', s: '....x...xxxx....', t: '............xx..', T: '..............xx' };
const END: DrumPattern = { k: 'X...............', c: 'X...............' };

const INTRO_A = `
  E5:.5 E5:.25 E5:.25 G5:.5 G5:.25 G5:.25 F#5:.5 F#5:.25 F#5:.25 D5:.5 D5:.25 D5:.25 |`;
const INTRO_C = `
  C5:.5 C5:.25 C5:.25 E5:.5 E5:.25 E5:.25 G5:1 E5:1 |`;
const INTRO = `${INTRO_A}
  E5:1 B4:1 E5:2 | ${INTRO_C}
  D5:.5 D5:.25 D5:.25 F#5:.5 F#5:.25 F#5:.25 A5:1 F#5:1 | ${INTRO_A}
  E5:1 G5:1 B5:2 | ${INTRO_C}
  D5:.5 F#5:.5 A5:.5 C6:.5 B5:2`;

const VERSE = `
  B4:1 E5:1 F#5:1 G5:1 |
  F#5:1.5 E5:.5 D5:2 |
  C5:1 E5:1 G5:1.5 F#5:.5 |
  F#5:2 D5:2 |
  B4:1 E5:1 F#5:1 G5:1 |
  A5:1.5 G5:.5 F#5:1 E5:1 |
  G5:1 E5:1 C5:1 E5:1 |
  F#5:3 r:1`;

const CHORUS = `
  G5:2 E5:1 G5:1 |
  A5:2 F#5:1 A5:1 |
  B5:4 |
  B5:.5 A5:.5 G5:.5 F#5:.5 E5:2 |
  G5:2 E5:1 G5:1 |
  A5:2 B5:1 C6:1 |
  D#6:2 B5:2 |
  F#5:.5 A5:.5 B5:.5 D#6:.5 F#6:2`;

const SOLO_A = `
  E5:.25 F#5:.25 G5:.25 B5:.25 E6:.25 B5:.25 G5:.25 F#5:.25 E5:.25 F#5:.25 G5:.25 B5:.25 E6:1 |
  C6:.25 B5:.25 G5:.25 E5:.25 C6:.25 B5:.25 G5:.25 E5:.25 G5:2 |
  A5:.25 F#5:.25 D5:.25 F#5:.25 A5:.25 D6:.25 A5:.25 F#5:.25 A5:2 |
  B5:.25 A5:.25 F#5:.25 D#5:.25 B4:.25 D#5:.25 F#5:.25 A5:.25 ^B5:2 |`;
const SOLO = `${SOLO_A}
  G5:.5 F#5:.5 E5:.5 D#5:.5 E5:.5 G5:.5 B5:1 |
  C6:.5 B5:.5 A5:.5 G5:.5 E5:2 |
  F#5:.5 G5:.5 A5:.5 D6:.5 C6:.5 A5:.5 F#5:1 |
  D#6:2 F#6:2 | ${SOLO_A}
  E6:.25 D6:.25 B5:.25 G5:.25 E6:.25 D6:.25 B5:.25 G5:.25 E6:.25 D6:.25 B5:.25 G5:.25 E6:1 |
  E6:.25 C6:.25 G5:.25 E5:.25 G5:.25 C6:.25 E6:.25 G6:.25 E6:2 |
  F#6:.25 D6:.25 A5:.25 F#5:.25 A5:.25 D6:.25 F#6:.25 A6:.25 F#6:2 |
  ^F#6:3 r:1`;

const OUTRO = `${INTRO_A}
  E5:1 B4:1 E5:2 |
  C5:.5 E5:.5 G5:.5 E5:.5 D5:.5 F#5:.5 A5:.5 F#5:.5 |
  E5:4`;

function build() {
  const s = new SongBuilder(170);
  const verse = () => s.section('verse', 16, (c) => c.chords('E:8 C:4 D:4')
    .guitar([GALLOP_MUTE, GALLOP_MUTE, GALLOP_MUTE, 'm-mmm-mmX---X---']).bass(BASS_GALLOP)
    .drums(D_VERSE, { fill: D_FILL }).lead(VERSE, 0).lead(VERSE, 8));
  const chorus = () => s.section('chorus', 16, (c) => c.chords('C:4 D:4 E:8 C:4 D:4 B:8')
    .guitar(['X-xxx-xxx-xxx-xx', GALLOP_OPEN]).bass('x-x-x-x-x-x-x-x-')
    .drums(D_CHORUS, { fill: D_FILL, crashEvery: 2 }).lead(CHORUS, 0).lead(CHORUS, 8));
  s.section('intro', 8, (c) => c.chords('E:8 C:4 D:4').guitar(['X-xxx-xxx-xxx-xx', GALLOP_OPEN])
    .bass(BASS_GALLOP).drums(D_VERSE, { fill: D_FILL, crashEvery: 4 }).lead(INTRO));
  verse();
  chorus();
  verse();
  chorus();
  s.section('solo', 16, (c) => c.chords('E:4 C:4 D:4 B:4')
    .guitar(['X-mmm-mmm-mmm-mm', GALLOP_MUTE, GALLOP_MUTE, GALLOP_MUTE]).bass(BASS_GALLOP)
    .drums(D_CHORUS, { fill: D_FILL, crashEvery: 4 }).lead(SOLO));
  chorus();
  s.section('outro', 4, (c) => c.chords('E:8 C:2 D:2 E:4')
    .guitar([GALLOP_OPEN, GALLOP_OPEN, 'x-------x-------', 'X---------------'])
    .bass([BASS_GALLOP, BASS_GALLOP, 'x-------x-------', 'x---------------'])
    .drums([D_VERSE, D_VERSE, D_CHORUS, END]).lead(OUTRO));
  return s.build('iron-gallop', { drive: 0.9, leadCut: 5400, leadLevel: 1.05 });
}

export const ironGallop = build();
