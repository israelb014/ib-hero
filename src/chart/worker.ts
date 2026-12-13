/// <reference lib="webworker" />
// Vite module worker: analyzes decoded audio and builds a chart off the main thread.
// Usage: new Worker(new URL('./chart/worker.ts', import.meta.url), { type: 'module' })
import { generateChart } from './generate';
import type { Chart } from './types';

export interface AnalyzeRequest { type: 'analyze'; samples: Float32Array; sampleRate: number; seed: number }
export type WorkerResponse =
  | { type: 'progress'; step: 2 | 3; p: number }
  | { type: 'done'; chart: Chart }
  | { type: 'error'; message: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const post = (m: WorkerResponse) => ctx.postMessage(m);

ctx.onmessage = (e: MessageEvent<AnalyzeRequest>) => {
  const msg = e.data;
  if (!msg || msg.type !== 'analyze') return;
  let lastStep = 0;
  let lastTime = 0;
  let lastP = -1;
  try {
    const chart = generateChart(msg.samples, msg.sampleRate, msg.seed >>> 0, (step, frac) => {
      const now = Date.now();
      const p = Math.max(0, Math.min(1, frac));
      // throttle: at most every 100 ms, but always on step change and completion
      if (step !== lastStep || p >= 1 || (now - lastTime >= 100 && p - lastP >= 0.01)) {
        lastStep = step;
        lastTime = now;
        lastP = p;
        post({ type: 'progress', step, p });
      }
    });
    post({ type: 'done', chart });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
