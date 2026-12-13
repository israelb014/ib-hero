// Internet Archive: netlabels + etree, no key needed.
import { fetchJSON } from '../platform/platform';
import { GENRES } from './genres';
import { parseLicense } from './license';
import type { SongRef } from './types';

const first = (v: unknown): string => (Array.isArray(v) ? String(v[0] ?? '') : v == null ? '' : String(v));
const esc = (s: string) => s.replace(/[\\"():[\]{}^~*?!+\-&|/]/g, ' ').trim();

export function archiveQuery(text: string, genre?: string): string {
  const parts = ['(collection:netlabels OR collection:etree)', 'mediatype:audio'];
  const g = GENRES.find((x) => x.id === genre);
  if (g) parts.push(g.ia);
  const t = esc(text);
  if (t) parts.push(`(title:(${t}) OR creator:(${t}) OR subject:(${t}))`);
  return parts.join(' AND ');
}

export async function searchArchive(text: string, genre?: string, rows = 30): Promise<SongRef[]> {
  const q = archiveQuery(text, genre);
  const fl = ['identifier', 'title', 'creator', 'subject', 'licenseurl', 'year'].map((f) => `fl[]=${f}`).join('&');
  const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&${fl}&rows=${rows}&page=1&sort[]=downloads+desc&output=json`;
  const j = await fetchJSON<{ response: { docs: Record<string, unknown>[] } }>(url);
  return j.response.docs.map((d) => {
    const id = first(d.identifier);
    const subj = Array.isArray(d.subject) ? (d.subject as string[]) : first(d.subject).split(/[;,]/);
    return {
      key: `ia:${id}`, source: 'archive', album: id,
      title: first(d.title) || id, artist: first(d.creator) || 'לא ידוע',
      genre: guessGenre(subj, genre), cover: `https://archive.org/services/img/${encodeURIComponent(id)}`,
      license: parseLicense(first(d.licenseurl)), page: `https://archive.org/details/${id}`, year: first(d.year),
    } as SongRef;
  });
}

function guessGenre(subj: string[], genre?: string): string | undefined {
  if (genre) return GENRES.find((g) => g.id === genre)?.label;
  const s = subj.join(' ').toLowerCase();
  for (const g of GENRES) if (s.includes(g.id === 'hiphop' ? 'hip' : g.id)) return g.label;
  return undefined;
}

interface IaFile { name: string; format?: string; title?: string; length?: string; creator?: string; track?: string }

/** Track list of an archive item (MP3s, prefer VBR / 128Kbps). */
export async function archiveTracks(album: SongRef): Promise<SongRef[]> {
  const id = album.album!;
  const j = await fetchJSON<{ files: IaFile[]; metadata: Record<string, unknown> }>(`https://archive.org/metadata/${encodeURIComponent(id)}`);
  const files = j.files ?? [];
  const pref = ['VBR MP3', '128Kbps MP3', 'MP3', '64Kbps MP3'];
  const mp3 = files.filter((f) => /\.mp3$/i.test(f.name) && pref.includes(f.format ?? ''));
  // keep one MP3 per base name, best format first
  const byBase = new Map<string, IaFile>();
  for (const f of mp3.sort((a, b) => pref.indexOf(a.format ?? '') - pref.indexOf(b.format ?? ''))) {
    const base = f.name.replace(/(_vbr|_64kb|_128kb)?\.mp3$/i, '');
    if (!byBase.has(base)) byBase.set(base, f);
  }
  const thumb = files.find((f) => f.name === '__ia_thumb.jpg') ? `https://archive.org/download/${id}/__ia_thumb.jpg` : album.cover;
  const lic = parseLicense(first(j.metadata?.licenseurl)) ?? album.license;
  const tracks = [...byBase.values()].sort((a, b) => (parseInt(a.track ?? '0') - parseInt(b.track ?? '0')) || a.name.localeCompare(b.name));
  return tracks.map((f) => ({
    key: `ia:${id}/${f.name}`, source: 'archive',
    title: f.title || f.name.replace(/\.mp3$/i, '').replace(/[_]+/g, ' '),
    artist: f.creator || first(j.metadata?.creator) || album.artist,
    duration: parseLength(f.length), genre: album.genre, cover: thumb, license: lic,
    page: `https://archive.org/details/${id}`,
    audioUrl: `https://archive.org/download/${encodeURIComponent(id)}/${f.name.split('/').map(encodeURIComponent).join('/')}`,
  }));
}

export function parseLength(s?: string): number | undefined {
  if (!s) return undefined;
  if (s.includes(':')) return s.split(':').reduce((a, x) => a * 60 + parseFloat(x), 0);
  const v = parseFloat(s);
  return isFinite(v) ? v : undefined;
}
