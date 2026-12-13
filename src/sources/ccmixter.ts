// ccMixter query API, no key needed. (No CORS headers: only in the apps, see platform.sourceAvailable)
import { fetchJSON } from '../platform/platform';
import { GENRES } from './genres';
import { parseLicense } from './license';
import { parseLength } from './archive';
import type { SongRef } from './types';

interface CcFile { download_url: string; file_format_info?: { 'default-ext'?: string; ps?: string } }
interface CcUpload {
  upload_id: number; upload_name: string; user_name: string; user_real_name?: string; file_page_url: string;
  license_url?: string; license_name?: string; files: CcFile[]; upload_tags?: string;
}

export async function searchCcMixter(text: string, genre?: string, limit = 30): Promise<SongRef[]> {
  const g = GENRES.find((x) => x.id === genre);
  const params = new URLSearchParams({ f: 'json', limit: String(limit), sort: 'rank' });
  if (text.trim()) params.set('search', text.trim());
  if (g) params.set('tags', g.cc);
  if (!text.trim() && !g) params.set('tags', 'instrumental');
  const list = await fetchJSON<CcUpload[]>(`https://ccmixter.org/api/query?${params}`);
  const out: SongRef[] = [];
  for (const u of list) {
    const f = u.files.find((x) => x.file_format_info?.['default-ext'] === 'mp3' || /\.mp3$/i.test(x.download_url));
    if (!f) continue;
    out.push({
      key: `cc:${u.upload_id}`, source: 'ccmixter', title: u.upload_name, artist: u.user_real_name || u.user_name,
      duration: parseLength(f.file_format_info?.ps), genre: g?.label ?? tagGenre(u.upload_tags),
      license: parseLicense(u.license_url, u.license_name), page: u.file_page_url, audioUrl: f.download_url,
    });
  }
  return out;
}

function tagGenre(tags?: string): string | undefined {
  const t = tags ?? '';
  for (const g of GENRES) if (t.includes(`,${g.cc},`)) return g.label;
  return undefined;
}
