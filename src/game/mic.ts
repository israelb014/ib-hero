// Microphone + YIN-family pitch detection (pitchy, McLeod pitch method) for real-guitar mode and the tuner.
import { PitchDetector } from 'pitchy';
import { settings } from '../core/store';
import { audioCtx } from './audio';

export interface PitchReading { freq: number; clarity: number; level: number; midi: number; pc: number; cents: number }

export class Mic {
  stream: MediaStream | null = null;
  private an: AnalyserNode | null = null;
  private buf = new Float32Array(2048);
  private det = PitchDetector.forFloat32Array(2048);
  private src: MediaStreamAudioSourceNode | null = null;

  async start(deviceId = settings.micId): Promise<void> {
    this.stop();
    const c = audioCtx();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.src = c.createMediaStreamSource(this.stream);
    this.an = c.createAnalyser();
    this.an.fftSize = 2048;
    this.src.connect(this.an);
    this.det.minVolumeDecibels = -50;
  }

  get active(): boolean { return !!this.an; }

  read(): PitchReading {
    const empty = { freq: 0, clarity: 0, level: 0, midi: 0, pc: -1, cents: 0 };
    if (!this.an) return empty;
    this.an.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(sum / this.buf.length);
    const level = Math.min(1, Math.max(0, (20 * Math.log10(rms + 1e-9) + 60) / 50));
    const [freq, clarity] = this.det.findPitch(this.buf, this.an.context.sampleRate);
    if (!(freq > 60 && freq < 1400) || clarity < 0.88 || level < 0.12) return { ...empty, level };
    const m = 69 + 12 * Math.log2(freq / 440);
    const midi = Math.round(m);
    return { freq, clarity, level, midi, pc: ((midi % 12) + 12) % 12, cents: Math.round((m - midi) * 100) };
  }

  stop(): void {
    this.src?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null; this.an = null; this.src = null;
  }
}

export async function listMics(): Promise<MediaDeviceInfo[]> {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput'); } catch { return []; }
}
