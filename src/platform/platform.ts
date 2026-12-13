// Which shell are we running in, and the platform-specific network path (no CORS on native).
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import cors from '../generated/cors.json';

declare const __APP_VERSION__: string;
export const VERSION: string = __APP_VERSION__;
export const REPO = 'israelb014/ib-hero';
export const DOWNLOAD_PAGE = 'https://israelb014.github.io/ib-hero/';

export interface DesktopBridge {
  platform: string;
  fetchBinary(url: string, id: number): Promise<ArrayBuffer>;
  fetchText(url: string): Promise<string>;
  onProgress(cb: (id: number, got: number, total: number) => void): void;
  openExternal(url: string): void;
  onUpdate(cb: (state: string, version: string) => void): void;
  installUpdate(): void;
  toggleFullscreen(): void;
}
declare global { interface Window { desktop?: DesktopBridge } }

export type PlatformKind = 'web' | 'android' | 'desktop';
export function platform(): PlatformKind {
  if (window.desktop) return 'desktop';
  if (Capacitor.getPlatform() === 'android') return 'android';
  return 'web';
}
export const isNative = () => platform() !== 'web';

/** Can this source be fetched here? (web build depends on the CORS check done at build time) */
export function sourceAvailable(src: 'archive' | 'ccmixter'): boolean {
  if (isNative()) return true;
  return !!(cors as unknown as Record<string, boolean>)[src];
}

export async function fetchText(url: string): Promise<string> {
  const p = platform();
  if (p === 'desktop') return window.desktop!.fetchText(url);
  if (p === 'android') {
    const r = await CapacitorHttp.get({ url, responseType: 'text' });
    if (r.status >= 400) throw new Error('HTTP ' + r.status);
    return typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}
export const fetchJSON = async <T = unknown>(url: string): Promise<T> => JSON.parse(await fetchText(url)) as T;

let progId = 0;
const progCbs = new Map<number, (got: number, total: number) => void>();
let progHooked = false;

export async function fetchBinary(url: string, onProgress?: (frac: number) => void, signal?: AbortSignal): Promise<ArrayBuffer> {
  const p = platform();
  if (p === 'desktop') {
    const d = window.desktop!;
    if (!progHooked) { progHooked = true; d.onProgress((id, got, total) => progCbs.get(id)?.(got, total)); }
    const id = ++progId;
    if (onProgress) progCbs.set(id, (g, t) => onProgress(t ? g / t : 0));
    try { return await d.fetchBinary(url, id); } finally { progCbs.delete(id); }
  }
  if (p === 'android') {
    onProgress?.(0.1);
    const r = await CapacitorHttp.get({ url, responseType: 'arraybuffer' });
    if (r.status >= 400) throw new Error('HTTP ' + r.status);
    const bin = atob(r.data as string);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    onProgress?.(1);
    return out.buffer;
  }
  const r = await fetch(url, { signal });
  if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
  const total = Number(r.headers.get('content-length')) || 0;
  const reader = r.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (total) onProgress?.(got / total);
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const part of parts) { out.set(part, o); o += part.length; }
  return out.buffer;
}

export function openExternal(url: string): void {
  if (window.desktop) window.desktop.openExternal(url);
  else window.open(url, '_blank', 'noopener');
}
