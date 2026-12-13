// "דרך האבק" - heavy blues-rock shuffle in E, 92 BPM. 12-bar verses, boogie riff.
import { SongBuilder, type DrumPattern } from './compose';

const BOOGIE = 'x-x6-6x-x7-6';
const BASS_BOOGIE = 'x-x5-56-67-6';
const D_MAIN: DrumPattern = { k: 'x.....x.x...', s: '...X.....X..', h: 'X.xX.xX.xX.x' };
const D_RIDE: DrumPattern = { k: 'x.....x.x..x', s: '...X..g..X..', r: 'X.xX.xX.xX.x' };
const D_FILL: DrumPattern = { k: 'x.....x.....', s: '...x.....xxX', t: '......xx....', T: '........x...' };
const BLUES12 = 'E:16 A:8 E:8 B:4 A:4 E:4 B:4';

const INTRO = `
  E4:2/3 G4:1/3 A4:2/3 Bb4:1/3 B4:1 G4:1 |
  B4:2/3 D5:1/3 E5:2 D5:2/3 B4:1/3 |
  E4:2/3 G4:1/3 A4:2/3 Bb4:1/3 B4:1 G4:1 |
  B4:2/3 D5:1/3 ^E5:1 r:2`;

const VERSE = `
  r:1 G4:2/3 A4:1/3 B4:2/3 A4:1/3 G4:2/3 E4:1/3 |
  ^B4:2 A4:2/3 G4:1/3 E4:1 |
  r:1 G4:2/3 A4:1/3 B4:2/3 D5:1/3 B4:2/3 A4:1/3 |
  ^E5:3 r:1 |
  r:1 A4:2/3 C5:1/3 D5:2/3 C5:1/3 A4:2/3 G4:1/3 |
  ^A4:2 G4:2/3 E4:1/3 G4:1 |
  r:1 E5:2/3 D5:1/3 B4:2/3 A4:1/3 G4:2/3 E4:1/3 |
  G4:1 A4:1 E4:2 |
  F#4:2/3 A4:1/3 B4:1 D5:1 B4:1 |
  C#5:2/3 B4:1/3 A4:1 E4:2 |
  G4:2/3 A4:1/3 G4:2/3 E4:1/3 D4:2/3 E4:1/3 r:1 |
  F#4:2/3 G4:1/3 ^B4:3`;

const CHORUS = `
  E5:2/3 E5:1/3 E5:1 D5:2/3 E5:1/3 ^G5:1 |
  E5:2 D5:2/3 C5:1/3 A4:1 |
  B4:2/3 D5:1/3 E5:1 D5:2/3 B4:1/3 A4:1 |
  ^B4:3 r:1 |
  C5:2/3 C5:1/3 E5:1 G5:1 E5:1 |
  F#5:2/3 E5:1/3 D5:1 A4:2 |
  B4:2/3 D5:1/3 E5:1 G5:2/3 E5:1/3 D5:1 |
  E5:3 r:1`;

const SOLO = `
  E5:1/3 G5:1/3 E5:1/3 D5:1/3 B4:1/3 A4:1/3 G4:1/3 A4:1/3 B4:1/3 D5:1/3 E5:1/3 G5:1/3 |
  ^A5:2 G5:2/3 E5:1/3 D5:1 |
  E5:1/3 D5:1/3 B4:1/3 D5:1/3 B4:1/3 A4:1/3 B4:1/3 A4:1/3 G4:1/3 A4:1/3 G4:1/3 E4:1/3 |
  G4:2/3 A4:1/3 Bb4:2/3 B4:1/3 D5:1 E5:1 |
  A5:1 G5:2/3 E5:1/3 G5:1/3 E5:1/3 D5:1/3 E5:1 |
  C5:1/3 D5:1/3 E5:1/3 ^A5:2 E5:1 |
  G5:1/3 E5:1/3 D5:1/3 E5:1/3 D5:1/3 B4:1/3 D5:1/3 B4:1/3 A4:1/3 B4:1/3 A4:1/3 G4:1/3 |
  E4:2/3 G4:1/3 A4:2/3 B4:1/3 ^E5:2 |
  F#5:1 D#5:2/3 B4:1/3 F#5:2/3 A5:1/3 F#5:1 |
  E5:1 C#5:2/3 A4:1/3 E5:2/3 C#5:1/3 A4:1 |
  B4:1/3 D5:1/3 E5:1/3 G5:1/3 A5:1/3 B5:1/3 ^B5:2 |
  B5:2/3 A5:1/3 F#5:1 D#5:1 B4:1`;

const OUTRO = `
  E5:2/3 D5:1/3 B4:2/3 G4:1/3 E4:2 |
  E4:4`;

function build() {
  const s = new SongBuilder(92, true);
  const chorus = () => s.section('chorus', 8, (c) => c.chords('A:8 E:8 C:4 D:4 E:8')
    .guitar(['X-----x--x-x', 'x-----x--x-x']).bass('x-xx-xx-xx-o')
    .drums(D_RIDE, { fill: D_FILL, crashEvery: 4 }).lead(CHORUS));
  const verse = () => s.section('verse', 12, (c) => c.chords(BLUES12)
    .guitar(BOOGIE).bass(BASS_BOOGIE).drums(D_MAIN, { fill: D_FILL }).lead(VERSE));
  s.section('intro', 4, (c) => c.chords('E:16').guitar(['X-x6-6x-x7-6', BOOGIE]).bass(BASS_BOOGIE)
    .drums(D_MAIN, { fill: D_FILL }).lead(INTRO));
  verse();
  chorus();
  verse();
  chorus();
  s.section('solo', 12, (c) => c.chords(BLUES12).guitar(['X-x6-6x-x7-6', BOOGIE, BOOGIE, BOOGIE]).bass(BASS_BOOGIE)
    .drums(D_RIDE, { fill: D_FILL, crashEvery: 4 }).lead(SOLO));
  chorus();
  s.section('outro', 2, (c) => c.chords('E:8').guitar([BOOGIE, 'X-----------']).bass([BASS_BOOGIE, 'x-----------'])
    .drums([D_MAIN, { k: 'X...........', c: 'X...........' }]).lead(OUTRO));
  return s.build('dust-road', { drive: 0.75, leadCut: 4800, leadLevel: 1.0 });
}

export const dustRoad = build();
