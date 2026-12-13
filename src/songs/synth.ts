// Renders a SongDef to audio with Tone.js (render page only; never import from the game).
//
// Design notes:
// - Every sound source (oscillators, noise) is started ONCE and gated by Tone envelopes. Tone's
//   stock instruments create new source nodes per note, which makes a 3-minute offline render
//   quadratic in Chrome; persistent sources keep it linear.
// - No DynamicsCompressor / look-ahead nodes: zero added latency, every hit sounds exactly at its
//   score time. Loudness is done afterwards in master.ts.
import * as Tone from 'tone';
import { SAMPLE_RATE, songTiming, type DrumKind, type SongDef } from './types';

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const db = (x: number) => Math.pow(10, x / 20);
type EnvOpts = { attack: number; decay: number; sustain: number; release: number };

/** A persistent oscillator gated by an amplitude envelope. */
class Voice {
  readonly osc: Tone.FatOscillator;
  readonly env: Tone.AmplitudeEnvelope;
  constructor(dest: Tone.InputNode, env: EnvOpts, opt: { count?: number; spread?: number; detune?: number } = {}) {
    this.osc = new Tone.FatOscillator({ type: 'sawtooth', count: opt.count ?? 2, spread: opt.spread ?? 14, detune: opt.detune ?? 0, frequency: 110 });
    this.env = new Tone.AmplitudeEnvelope(env);
    this.osc.connect(this.env);
    this.env.connect(dest);
    this.osc.start(0);
  }
  play(freq: number, dur: number, t: number, vel: number) {
    this.osc.frequency.setValueAtTime(freq, t);
    this.env.triggerAttackRelease(dur, t, vel);
  }
}

/** Fixed set of voices; a chord takes several. Events must be fed in time order. */
class Pool {
  private voices: { v: Voice; free: number }[] = [];
  constructor(make: () => Voice, n: number, private release: number) {
    for (let i = 0; i < n; i++) this.voices.push({ v: make(), free: 0 });
  }
  play(freq: number, dur: number, t: number, vel: number) {
    let best = this.voices.find((v) => v.free <= t);
    if (!best) best = this.voices.reduce((a, v) => (v.free < a.free ? v : a));
    best.v.play(freq, dur, t, vel);
    best.free = t + dur + this.release * 3 + 0.02;
  }
}

/** Percussive envelope (sustain 0) after a persistent source and an optional chain; returns a trigger. */
function perc(src: Tone.ToneAudioNode, chain: Tone.ToneAudioNode[], decay: number, dest: Tone.InputNode) {
  const env = new Tone.AmplitudeEnvelope({ attack: 0.0005, decay, sustain: 0, release: 0.01 });
  let node: Tone.ToneAudioNode = src;
  for (const c of chain) { node.connect(c); node = c; }
  node.connect(env);
  env.connect(dest);
  return (t: number, v: number) => env.triggerAttack(t, v);
}

/** Pitched drum: persistent oscillator with a pitch drop per hit. */
function drumOsc(type: 'sine' | 'triangle', f: number, mult: number, drop: number, decay: number, dest: Tone.InputNode) {
  const osc = new Tone.Oscillator({ type, frequency: f }).start(0);
  const hit = perc(osc, [], decay, dest);
  return (t: number, v: number) => {
    osc.frequency.setValueAtTime(f * mult, t);
    osc.frequency.exponentialRampToValueAtTime(f, t + drop);
    hit(t, v);
  };
}

export interface RenderOptions {
  /** render only these parts (for stem checks) */
  only?: ('drums' | 'bass' | 'guitar' | 'lead')[];
  /** render only the first N seconds (debug) */
  seconds?: number;
}

export async function renderSong(song: SongDef, opt: RenderOptions = {}): Promise<AudioBuffer> {
  const tm = songTiming(song);
  const T = (b: number) => tm.t0 + b * tm.spb;
  const want = (p: 'drums' | 'bass' | 'guitar' | 'lead') => !opt.only || opt.only.includes(p);
  const len = opt.seconds ? Math.min(tm.samples, Math.round(opt.seconds * SAMPLE_RATE)) : tm.samples;
  const tEnd = len / SAMPLE_RATE;
  const ts = performance.now();
  const buf = await Tone.Offline(async () => {
    const out = new Tone.Gain(1).toDestination();
    const reverb = new Tone.Reverb({ decay: 2.2, preDelay: 0.012, wet: 1 });
    await reverb.ready;
    reverb.connect(out);
    const rvSend = (level: number) => { const g = new Tone.Gain(level); g.connect(reverb); return g; };
    const G = (dB: number) => new Tone.Gain(db(dB));
    const P = (p: number) => new Tone.Panner(p);
    const F = (type: BiquadFilterType, frequency: number, Q = 1) => new Tone.Filter({ type, frequency, Q });

    // ---------------- drums ----------------
    if (want('drums')) {
      const bus = G(1.5).connect(out);
      const noise = new Tone.Noise('white').start(0);
      const kickBus = G(0);
      kickBus.chain(new Tone.Distortion({ distortion: 0.1, oversample: 'none' }), bus);
      const kickBody = drumOsc('sine', mtof(31), 5, 0.045, 0.34, kickBus);
      const kickClick = perc(noise, [F('highpass', 2500), G(-15)], 0.008, bus);
      const snareG = G(-4);
      snareG.connect(bus); snareG.connect(rvSend(0.16));
      const snareNoise = perc(noise, [F('bandpass', 3200, 0.6)], 0.19, snareG);
      const snareBody = drumOsc('triangle', mtof(53), 1.7, 0.02, 0.13, G(-5).connect(bus));
      const hatBus = G(-13); hatBus.chain(P(0.25), bus);
      const hatF = F('highpass', 7500);
      noise.connect(hatF);
      const hat = perc(hatF, [], 0.045, hatBus);
      const ohat = perc(hatF, [], 0.3, hatBus);
      // metallic bank (808-style square cluster) for crash / ride
      const metal = new Tone.Gain(0.25);
      for (const r of [1, 1.4471, 1.617, 1.9265, 2.5028, 2.6637]) new Tone.Oscillator({ type: 'square', frequency: 317 * r }).start(0).connect(metal);
      const crashBus = G(-10); crashBus.chain(P(-0.3), bus); crashBus.connect(rvSend(0.2));
      const crashN = perc(noise, [F('highpass', 4200)], 1.7, crashBus);
      const crashM = perc(metal, [F('highpass', 5200), G(-12)], 1.4, crashBus);
      const rideBus = G(-20); rideBus.chain(P(0.35), bus);
      const rideM = perc(metal, [F('bandpass', 7400, 2.5)], 0.5, rideBus);
      const rideN = perc(noise, [F('highpass', 9000), G(-10)], 0.12, rideBus);
      const tomRv = rvSend(0.12);
      const mkTom = (f: number, pan: number) => { const g = G(-4); g.chain(P(pan), bus); g.connect(tomRv); return drumOsc('sine', f, 2.2, 0.06, 0.35, g); };
      const tomH = mkTom(mtof(50), -0.2), tomL = mkTom(mtof(43), 0.25);
      const stickN = perc(noise, [F('bandpass', 2600, 3), G(-2)], 0.025, bus);
      const stickT = perc(new Tone.Oscillator({ type: 'triangle', frequency: mtof(88) }).start(0), [G(-10)], 0.035, bus);

      const drum = (k: DrumKind, t: number, v: number) => {
        switch (k) {
          case 'kick': kickBody(t, v); kickClick(t, v); break;
          case 'snare': snareNoise(t, v); snareBody(t, v); break;
          case 'hat': hat(t, v); break;
          case 'ohat': ohat(t, v); break;
          case 'crash': crashN(t, v); crashM(t, v * 0.8); break;
          case 'ride': rideM(t, v); rideN(t, v); break;
          case 'tomH': tomH(t, v); break;
          case 'tomL': tomL(t, v); break;
          case 'stick': stickN(t, v); stickT(t, v); break;
        }
      };
      // hits are sorted by beat, so every envelope is scheduled in time order
      for (const h of song.drums) if (T(h.b) < tEnd) drum(h.k, T(h.b), h.v);
    }

    // ---------------- bass ----------------
    if (want('bass')) {
      const bus = G(-8).connect(out);
      const osc = new Tone.FatOscillator({ type: 'sawtooth', count: 2, spread: 8, frequency: 41 }).start(0);
      const sub = new Tone.Oscillator({ type: 'sine', frequency: 41 }).start(0);
      const filt = new Tone.Filter({ type: 'lowpass', Q: 1.2, rolloff: -24, frequency: 0 });
      const fenv = new Tone.FrequencyEnvelope({ attack: 0.002, decay: 0.18, sustain: 0.35, release: 0.1, baseFrequency: 110, octaves: 3.3 });
      fenv.connect(filt.frequency);
      const env = new Tone.AmplitudeEnvelope({ attack: 0.004, decay: 0.3, sustain: 0.75, release: 0.06 });
      const subEnv = new Tone.AmplitudeEnvelope({ attack: 0.004, decay: 0.2, sustain: 0.85, release: 0.06 });
      osc.chain(filt, env, new Tone.Distortion({ distortion: 0.3, oversample: 'none' }), F('lowpass', 2400), G(-2), bus);
      sub.chain(subEnv, G(-8), bus);
      for (const n of song.bass) {
        const t = T(n.b);
        if (t >= tEnd) break;
        const d = Math.max(0.05, n.d * tm.spb - 0.02);
        osc.frequency.setValueAtTime(mtof(n.m), t);
        sub.frequency.setValueAtTime(mtof(n.m), t);
        env.triggerAttackRelease(d, t, n.v);
        subEnv.triggerAttackRelease(d, t, n.v);
        fenv.triggerAttackRelease(d, t, n.v);
      }
    }

    // ---------------- rhythm guitars (double tracked, hard L / R) ----------------
    if (want('guitar')) {
      const bus = G(-1).connect(out);
      const side = (pan: number, detune: number, mute: boolean) => {
        const input = G(-8);
        input.chain(
          F('highpass', 110),
          new Tone.Distortion({ distortion: mute ? song.sound.drive * 0.85 : song.sound.drive, oversample: '2x' }),
          new Tone.Filter({ type: 'peaking', frequency: 520, Q: 0.8, gain: -3 }),
          new Tone.Filter({ type: 'peaking', frequency: 1800, Q: 0.9, gain: 3 }),
          new Tone.Filter({ type: 'lowpass', frequency: mute ? 1500 : 4300, rolloff: -24, Q: 0.6 }),
          P(pan),
          G(mute ? -6.5 : -9),
          bus,
        );
        const env = mute ? { attack: 0.002, decay: 0.09, sustain: 0.12, release: 0.05 } : { attack: 0.003, decay: 0.4, sustain: 0.8, release: 0.12 };
        return new Pool(() => new Voice(input, env, { count: 2, spread: 16, detune }), 6, env.release);
      };
      const sides = [
        { open: side(-0.85, -4, false), mute: side(-0.85, -4, true), lag: 0 },
        { open: side(0.85, 5, false), mute: side(0.85, 5, true), lag: 0.006 },
      ];
      const SHAPE: Record<string, number[]> = { '5': [0, 7, 12], '6': [0, 9, 12], '7': [0, 10, 12], '1': [0, 12] };
      for (const g of song.guitar) {
        const t = T(g.b);
        if (t >= tEnd) break;
        const d = Math.max(0.04, g.d * tm.spb - (g.mute ? 0.01 : 0.025));
        for (const sd of sides) {
          const pool = g.mute ? sd.mute : sd.open;
          for (const iv of SHAPE[g.shape]) pool.play(mtof(g.root + iv), d, t + sd.lag, g.v);
        }
      }
    }

    // ---------------- lead guitar ----------------
    if (want('lead')) {
      const osc = new Tone.FatOscillator({ type: 'sawtooth', count: 2, spread: 10, frequency: 440 }).start(0);
      const filt = new Tone.Filter({ type: 'lowpass', Q: 1, rolloff: -12, frequency: 0 });
      const fenv = new Tone.FrequencyEnvelope({ attack: 0.003, decay: 0.35, sustain: 0.55, release: 0.2, baseFrequency: 900, octaves: 2.6 });
      fenv.connect(filt.frequency);
      const env = new Tone.AmplitudeEnvelope({ attack: 0.004, decay: 0.25, sustain: 0.85, release: 0.12 });
      const leadOut = new Tone.Gain(db(-9) * song.sound.leadLevel).connect(out);
      const post = G(0);
      osc.chain(
        filt, env, G(-4),
        new Tone.Distortion({ distortion: 0.55, oversample: '2x' }),
        F('highpass', 220),
        new Tone.Filter({ type: 'peaking', frequency: 2300, Q: 0.9, gain: 4 }),
        new Tone.Filter({ type: 'lowpass', frequency: song.sound.leadCut, rolloff: -24 }),
        post,
      );
      post.connect(leadOut);
      const delay = new Tone.FeedbackDelay({ delayTime: tm.spb * 0.75, feedback: 0.28, wet: 1 });
      post.chain(new Tone.Gain(0.16), delay, P(0.4), leadOut);
      post.connect(rvSend(0.22));
      const notes = [...song.lead].sort((a, b) => a.b - b.b);
      const det = osc.detune;
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        const t = T(n.b);
        if (t >= tEnd) break;
        const nextT = i + 1 < notes.length ? T(notes[i + 1].b) : Infinity;
        const d = Math.max(0.05, Math.min(n.d * tm.spb - 0.015, nextT - t - 0.008));
        osc.frequency.setValueAtTime(mtof(n.m), t);
        env.triggerAttackRelease(d, t, n.v);
        fenv.triggerAttackRelease(d, t, n.v);
        if (n.bend) {
          det.setValueAtTime(-100 * n.bend, t);
          det.linearRampToValueAtTime(0, t + Math.min(0.16, d * 0.45));
        } else det.setValueAtTime(0, t);
        if (d > 0.5) { // vibrato on held notes
          const rate = 5.6, depth = 22;
          let k = 0;
          det.setValueAtTime(0, t + 0.25);
          for (let x = t + 0.25 + 0.5 / rate; x < t + d - 0.05; x += 0.5 / rate) det.linearRampToValueAtTime(k++ % 2 ? -depth : depth, x);
          det.linearRampToValueAtTime(0, t + d);
        }
      }
    }
    console.warn(`[synth] ${song.id}: graph + schedule ${(performance.now() - ts).toFixed(0)} ms`);
  }, len / SAMPLE_RATE, 2, SAMPLE_RATE);
  console.warn(`[synth] ${song.id}: total ${(performance.now() - ts).toFixed(0)} ms`);
  const ab = buf.get();
  if (!ab) throw new Error('render failed');
  return ab;
}
