// One AudioContext for the whole app. AudioContext time is the only clock for note timing.
import { settings } from '../core/store';

let ctx: AudioContext | null = null;
let musicGain: GainNode, sfxGain: GainNode;

export function audioCtx(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.connect(ctx.destination);
    sfxGain.connect(ctx.destination);
    applyVolumes();
  }
  if (ctx.state === 'suspended' && !paused) ctx.resume().catch(() => undefined);
  return ctx;
}
let paused = false;

export function applyVolumes(): void {
  if (!ctx) return;
  musicGain.gain.value = settings.musicVol;
  sfxGain.gain.value = settings.sfxVol;
}

/** Context time currently heard from the speakers, at performance-time `perf` (default now). */
export function heardCtxTime(perf = performance.now()): number {
  const c = audioCtx();
  const ts = c.getOutputTimestamp?.();
  if (ts && ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0 && c.state === 'running') {
    return ts.contextTime + (perf - ts.performanceTime) / 1000;
  }
  return c.currentTime - (c.outputLatency || c.baseLatency || 0);
}

export async function decodeAudio(buf: ArrayBuffer): Promise<AudioBuffer> {
  return audioCtx().decodeAudioData(buf.slice(0));
}

/** Plays a song buffer; songTime() is seconds into the song as heard, adjusted by the user's offset. */
export class SongPlayer {
  private src: AudioBufferSourceNode | null = null;
  private start = 0;           // ctx time at which song t=0 plays
  private pausedAt = -1;
  ended = false;
  constructor(public buffer: AudioBuffer) {}

  play(lead = 2.2, from = 0): void {
    const c = audioCtx();
    this.stopSource();
    const s = c.createBufferSource();
    s.buffer = this.buffer;
    s.connect(musicGain);
    const at = c.currentTime + lead;
    s.start(at, Math.max(0, from));
    this.start = at - from;
    this.src = s;
    this.ended = false;
    s.onended = () => { if (this.src === s && this.pausedAt < 0) this.ended = true; };
  }

  /** Song time at performance time `perf` (input event timestamps), corrected for audio latency. */
  songTime(perf?: number): number {
    if (this.pausedAt >= 0) return this.pausedAt;
    return heardCtxTime(perf) - this.start - settings.audioOffset / 1000;
  }

  /** Time to draw (adds the visual offset). */
  visualTime(): number { return this.songTime() + settings.videoOffset / 1000; }

  get duration(): number { return this.buffer.duration; }

  async pause(): Promise<void> {
    if (this.pausedAt >= 0) return;
    this.pausedAt = this.songTime();
    paused = true;
    await audioCtx().suspend();
  }

  async resume(): Promise<void> {
    if (this.pausedAt < 0) return;
    paused = false;
    await audioCtx().resume();
    this.pausedAt = -1;
  }

  stopSource(): void {
    if (this.src) { try { this.src.onended = null; this.src.stop(); } catch { /* not started */ } this.src.disconnect(); this.src = null; }
  }

  async stop(): Promise<void> {
    this.stopSource();
    if (paused) { paused = false; this.pausedAt = -1; await audioCtx().resume(); }
  }
}

// ---- small synthesized sound effects (no samples) ----
export function sfx(kind: 'miss' | 'star' | 'click' | 'fail' | 'tick'): void {
  const c = audioCtx();
  if (c.state !== 'running') return;
  const t = c.currentTime;
  const g = c.createGain();
  g.connect(sfxGain);
  if (kind === 'miss') {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.18);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); o.start(t); o.stop(t + 0.22);
  } else if (kind === 'star') {
    [523, 659, 784, 1047].forEach((f, i) => {
      const o = c.createOscillator();
      const gg = c.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      gg.gain.setValueAtTime(0, t + i * 0.06);
      gg.gain.linearRampToValueAtTime(0.18, t + i * 0.06 + 0.01);
      gg.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.5);
      o.connect(gg); gg.connect(g); o.start(t + i * 0.06); o.stop(t + i * 0.06 + 0.55);
    });
    g.gain.value = 1;
  } else if (kind === 'fail') {
    const o = c.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(80, t + 1.2);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    o.connect(g); o.start(t); o.stop(t + 1.35);
  } else {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = kind === 'tick' ? 1500 : 900;
    g.gain.setValueAtTime(kind === 'tick' ? 0.5 : 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g); o.start(t); o.stop(t + 0.06);
  }
}

/** Schedule metronome ticks (for latency calibration) at given ctx times. */
export function scheduleTick(at: number): void {
  const c = audioCtx();
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.value = 1500;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.6, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
  o.connect(g); g.connect(sfxGain);
  o.start(at); o.stop(at + 0.07);
}
