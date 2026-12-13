import type { License } from './types';

/** "http://creativecommons.org/licenses/by-nc-sa/3.0/" -> { label: "CC BY-NC-SA 3.0" } */
export function parseLicense(url?: string | null, name?: string): License | undefined {
  if (!url) return name ? { label: name, url: '' } : undefined;
  const u = url.replace(/^http:/, 'https:');
  const m = /creativecommons\.org\/licenses\/([a-z-+]+)\/?([\d.]+)?/i.exec(u);
  if (m) return { label: `CC ${m[1].toUpperCase().replace('+', '+')}${m[2] ? ' ' + m[2] : ''}`, url: u };
  if (/publicdomain\/zero/i.test(u)) return { label: 'CC0', url: u };
  if (/publicdomain\/mark/i.test(u)) return { label: 'נחלת הכלל', url: u };
  return { label: name || 'רישיון', url: u };
}

/** Licenses that allow streaming for a free non-commercial game: all CC licenses. */
export const isOpen = (l?: License) => !!l && (/^CC/.test(l.label) || l.label === 'נחלת הכלל');
