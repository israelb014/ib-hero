// Song cards, covers and attribution (shared by library, my files, difficulty and results).
import type { SongRef } from '../sources/types';
import type { BuiltinRef } from '../sources/builtin';
import { bestOfSong } from '../core/store';
import { sourceAvailable } from '../platform/platform';
import { esc, fmtTime } from './dom';
import { I } from './icons';
import { ring } from './ring';

const MOTIF: Record<string, string> = { bolt: I.bolt, flame: I.sparkle, road: I.speed, star: I.star, skull: I.crowd, guitar: I.guitar, wave: I.wave };

function hueOf(s: string): number { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }

export function coverHtml(ref: SongRef): string {
  if (ref.source === 'builtin') {
    const b = ref as BuiltinRef;
    return `<div class="cover" style="background:linear-gradient(135deg,${b.from},${b.to})">${MOTIF[b.motif] ?? I.guitar}</div>`;
  }
  const h = hueOf(ref.key);
  const fallback = `background:linear-gradient(135deg,hsl(${h} 70% 42%),hsl(${(h + 50) % 360} 70% 22%))`;
  const icon = ref.source === 'file' ? I.music : ref.source === 'ccmixter' ? I.mix : I.archive;
  if (ref.cover) return `<div class="cover" style="${fallback}">${icon}<img src="${esc(ref.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" style="position:absolute;inset:0"></div>`;
  return `<div class="cover" style="${fallback}">${icon}</div>`;
}

export function licenseBadge(ref: SongRef): string {
  if (!ref.license) return '';
  return `<span class="badge cc">${esc(ref.license.label)}</span>`;
}

export function needsApp(ref: SongRef): boolean {
  return (ref.source === 'archive' || ref.source === 'ccmixter') && !sourceAvailable(ref.source);
}

export function songCard(ref: SongRef, i = 0): string {
  const best = bestOfSong(ref.key);
  const side = best ? ring(best.percent / 100, { size: 46, stroke: 5, color: 'var(--g)', inner: `<small style="font-size:11px">${Math.round(best.percent)}%</small>` }) : '';
  return `<button class="card song" data-key="${esc(ref.key)}" style="animation-delay:${Math.min(i, 12) * 30}ms">
    ${coverHtml(ref)}
    <div class="grow">
      <div class="t ell">${esc(ref.title)}</div>
      <div class="a ell">${esc(ref.artist)}</div>
      <div class="meta">
        ${ref.album ? `<span class="len">${I.folder}</span>` : `<span class="len ltr">${fmtTime(ref.duration)}</span>`}
        ${ref.genre ? `<span class="chip">${esc(ref.genre)}</span>` : ''}
        ${licenseBadge(ref)}
        ${needsApp(ref) ? `<span class="badge app">זמין באפליקציה</span>` : ''}
      </div>
    </div>
    <div class="side">${side}</div>
  </button>`;
}

/** Attribution line: artist, title, license badge and a link to the original page. */
export function attribution(ref: SongRef): string {
  if (ref.source === 'builtin') return `<div class="attrib">${I.music} שיר מקורי של IB Hero</div>`;
  if (ref.source === 'file') return `<div class="attrib">${I.folder} קובץ מהמכשיר שלך</div>`;
  return `<div class="attrib">
    <span>${esc(ref.artist)} · ${esc(ref.title)}</span>
    ${licenseBadge(ref)}
    ${ref.license?.url ? `<a href="${esc(ref.license.url)}" target="_blank" rel="noopener" data-ext>רישיון</a>` : ''}
    ${ref.page ? `<a href="${esc(ref.page)}" target="_blank" rel="noopener" data-ext>${I.link}${ref.source === 'archive' ? 'Internet Archive' : 'ccMixter'}</a>` : ''}
  </div>`;
}
