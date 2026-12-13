// Map a pitch class to an easy, open-position guitar spot (frets 0..5).
// Strings: 0=E2 1=A2 2=D3 3=G3 4=B3 5=E4 (standard tuning)
export const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
export const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** All (string, fret) spots with fret 0..5 that play pitch class pc. */
export function spotsFor(pc: number): { str: number; fret: number }[] {
  const out: { str: number; fret: number }[] = [];
  for (let s = 0; s < 6; s++) {
    const f = (((pc - OPEN_MIDI[s]) % 12) + 12) % 12;
    if (f <= 5) out.push({ str: s, fret: f });
  }
  return out;
}

/**
 * Pick a spot close to the previous one (small hand movement), preferring the middle strings
 * and low frets. `pref` is a 0..1 hint (e.g. lane position) that nudges toward higher strings.
 */
export function guitarSpot(pc: number, prev?: { str: number; fret: number }, pref = 0.5): { str: number; fret: number } {
  const spots = spotsFor(((pc % 12) + 12) % 12);
  let best = spots[0];
  let bestCost = Infinity;
  for (const sp of spots) {
    let cost = sp.fret * 0.35 + Math.abs(sp.str / 5 - pref) * 2;
    if (prev) cost += Math.abs(sp.str - prev.str) * 0.6 + Math.abs(sp.fret - prev.fret) * 0.25;
    if (cost < bestCost) { bestCost = cost; best = sp; }
  }
  return { ...best };
}
