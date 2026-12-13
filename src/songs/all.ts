// All built-in song scores (data only, no Tone.js). Used by the chart builder and the render page.
import type { SongDef } from './types';
import { dustRoad } from './dust-road';
import { nightShift } from './night-shift';
import { asphalt } from './asphalt';
import { summerJump } from './summer-jump';
import { ironGallop } from './iron-gallop';

export const ALL_SONGS: SongDef[] = [dustRoad, nightShift, asphalt, summerJump, ironGallop];
