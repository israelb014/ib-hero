// Song library: built-in songs, Internet Archive, ccMixter and the player's own files, in one screen.
import { hashBytes } from '../chart/hash';
import { hasAudio } from '../core/cache';
import { cacheFileAudio } from '../core/loader';
import { addRecentFile, recentFiles } from '../core/store';
import { archiveTracks, searchArchive } from '../sources/archive';
import { builtinRefs } from '../sources/builtin';
import { searchCcMixter } from '../sources/ccmixter';
import { GENRES } from '../sources/genres';
import type { SongRef } from '../sources/types';
import { DOWNLOAD_PAGE, openExternal, sourceAvailable } from '../platform/platform';
import { coverHtml, licenseBadge, needsApp, songCard } from '../ui/cards';
import { esc, fmtTime, h, toast } from '../ui/dom';
import { I } from '../ui/icons';
import { ring } from '../ui/ring';
import { go } from '../ui/router';
import { sel } from '../ui/state';
import { bestOfSong } from '../core/store';

type Tab = 'builtin' | 'archive' | 'ccmixter' | 'files';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'builtin', label: 'שירי הבית', icon: I.house },
  { id: 'archive', label: 'ארכיון', icon: I.archive },
  { id: 'ccmixter', label: 'ccMixter', icon: I.mix },
  { id: 'files', label: 'הקבצים שלי', icon: I.folder },
];
const ACCEPT = '.mp3,.m4a,.ogg,.oga,.wav,.flac,audio/*';

let lastTab: Tab = 'builtin';
let lastGenre = '';
let lastQuery = '';
const resultCache = new Map<string, SongRef[]>();

export function library(root: HTMLElement, params: Record<string, unknown>): () => void {
  let tab: Tab = (params.tab as Tab) ?? lastTab;
  let genre = lastGenre;
  let query = lastQuery;
  let token = 0;
  let timer = 0;
  root.innerHTML = `<div class="page">
    <div class="topbar"><h1>${sel.wantMode === 'guitar' ? 'בחר שיר לגיטרה' : 'בחירת שיר'}</h1></div>
    <div class="lib">
      <aside class="lib-side">
        <label class="searchbar">${I.search}<input type="search" placeholder="חפש שיר, אמן או סגנון" enterkeyhint="search" value="${esc(query)}"></label>
        <div class="scroller src-pills">${TABS.map((t) => `<button class="pill" data-tab="${t.id}">${t.icon}${t.label}</button>`).join('')}</div>
        <div class="scroller genre-chips">${GENRES.map((g) => `<button class="chip" data-genre="${g.id}">${g.label}</button>`).join('')}</div>
      </aside>
      <section class="lib-main"><div class="songs"></div></section>
    </div>
  </div>`;
  const list = root.querySelector<HTMLElement>('.songs')!;
  const input = root.querySelector<HTMLInputElement>('input')!;
  if (params.focus) setTimeout(() => input.focus(), 50);

  const paint = () => {
    root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    root.querySelectorAll<HTMLElement>('[data-genre]').forEach((b) => b.classList.toggle('on', b.dataset.genre === genre));
    (root.querySelector('.genre-chips') as HTMLElement).style.display = tab === 'archive' || tab === 'ccmixter' ? '' : 'none';
  };

  const show = (refs: SongRef[], emptyMsg = 'לא נמצאו שירים') => {
    if (!refs.length) { list.innerHTML = `<div class="empty">${emptyMsg}</div>`; return; }
    list.innerHTML = refs.map((r, i) => songCard(r, i)).join('');
    list.querySelectorAll<HTMLElement>('.song').forEach((el, i) => el.addEventListener('click', () => pick(refs[i])));
  };

  const load = async () => {
    lastTab = tab; lastGenre = genre; lastQuery = query;
    paint();
    const my = ++token;
    if (tab === 'builtin') {
      const q = query.trim();
      show(builtinRefs().filter((r) => !q || r.title.includes(q) || r.genre?.includes(q) || r.artist.toLowerCase().includes(q.toLowerCase())));
      return;
    }
    if (tab === 'files') { filesView(list); return; }
    if (!sourceAvailable(tab)) {
      list.innerHTML = appOnly(tab);
      list.querySelector('[data-dl]')?.addEventListener('click', () => openExternal(DOWNLOAD_PAGE));
      return;
    }
    if (tab === 'archive' && !query.trim() && !genre) genre = 'rock';
    paint();
    const key = `${tab}|${query.trim()}|${genre}`;
    const cached = resultCache.get(key);
    if (cached) { show(cached); return; }
    list.innerHTML = '<div class="spinner"></div>';
    try {
      const refs = tab === 'archive' ? await searchArchive(query, genre) : await searchCcMixter(query, genre);
      if (my !== token) return;
      resultCache.set(key, refs);
      show(refs);
    } catch (e) {
      if (my !== token) return;
      console.warn(e);
      list.innerHTML = `<div class="empty">${I.globe}<p>אין חיבור למקור המוזיקה כרגע.</p><button class="btn" data-retry>${I.refresh} נסה שוב</button></div>`;
      list.querySelector('[data-retry]')?.addEventListener('click', load);
    }
  };

  root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab as Tab; load(); }));
  root.querySelectorAll<HTMLElement>('[data-genre]').forEach((b) => b.addEventListener('click', () => { genre = genre === b.dataset.genre ? '' : b.dataset.genre!; load(); }));
  input.addEventListener('input', () => {
    query = input.value;
    clearTimeout(timer);
    timer = window.setTimeout(() => { if (tab === 'files' || tab === 'builtin') load(); else if (query.trim().length >= 2 || !query.trim()) load(); }, 550);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(timer); input.blur(); load(); } });
  load();
  return () => { token++; clearTimeout(timer); };
}

function appOnly(src: 'archive' | 'ccmixter'): string {
  return `<div class="card notice">${I.info}<div class="grow"><b>${src === 'ccmixter' ? 'ccMixter' : 'Internet Archive'} זמין באפליקציה</b>
    <div class="mute" style="font-size:14px">המקור הזה לא מאפשר הורדה ישירה מהדפדפן. באפליקציה ל-Android, Windows ו-Linux הוא עובד מלא.</div></div>
    <button class="btn primary" data-dl>${I.download} להורדה</button></div>`;
}

export function pick(ref: SongRef): void {
  if (needsApp(ref)) { appSheet(ref); return; }
  if (ref.album) { albumSheet(ref); return; }
  sel.ref = ref;
  sel.loaded = null;
  go('analyze');
}

function sheet(inner: string): HTMLElement {
  const bg = h(`<div class="sheet-bg"><div class="card sheet">${inner}</div></div>`);
  bg.addEventListener('click', (e) => { if (e.target === bg) bg.remove(); });
  bg.querySelector('[data-close]')?.addEventListener('click', () => bg.remove());
  document.body.append(bg);
  return bg;
}

function appSheet(ref: SongRef): void {
  const s = sheet(`<div class="row" style="margin-bottom:12px">${coverHtml(ref)}<div class="grow"><b class="ell" style="display:block">${esc(ref.title)}</b><span class="mute">${esc(ref.artist)}</span></div><button class="iconbtn" data-close>${I.close}</button></div>
    <p>השיר הזה זמין באפליקציה. הורד את IB Hero למחשב או לטלפון כדי לנגן אותו.</p>
    <button class="btn primary" style="width:100%" data-dl>${I.download} לדף ההורדה</button>`);
  s.querySelector('[data-dl]')?.addEventListener('click', () => openExternal(DOWNLOAD_PAGE));
}

async function albumSheet(album: SongRef): Promise<void> {
  const s = sheet(`<div class="row" style="margin-bottom:12px">${coverHtml(album)}<div class="grow"><b class="ell" style="display:block;font-size:18px">${esc(album.title)}</b><span class="mute">${esc(album.artist)}</span> ${licenseBadge(album)}</div><button class="iconbtn" data-close aria-label="סגור">${I.close}</button></div>
    <div class="tracks"><div class="spinner"></div></div>`);
  const box = s.querySelector<HTMLElement>('.tracks')!;
  try {
    const tracks = await archiveTracks(album);
    if (!tracks.length) { box.innerHTML = '<div class="empty">אין באלבום הזה קבצי MP3</div>'; return; }
    box.innerHTML = tracks.map((t, i) => `<button class="track" data-i="${i}"><span class="num">${i + 1}</span><span class="grow ell"><b>${esc(t.title)}</b><br><small class="mute">${esc(t.artist)}</small></span><span class="len ltr mute">${fmtTime(t.duration)}</span>${I.play}</button>`).join('');
    box.querySelectorAll<HTMLElement>('.track').forEach((b) => b.addEventListener('click', () => { s.remove(); pick(tracks[+b.dataset.i!]); }));
  } catch {
    box.innerHTML = '<div class="empty">לא הצלחתי לטעון את רשימת השירים</div>';
  }
}

// ---------- my files ----------
function filesView(list: HTMLElement): void {
  list.innerHTML = `<label class="upload" tabindex="0">
      <span class="up-ic">${I.upload}</span><b>בחר קובץ מהמכשיר</b>
      <span class="mute ltr">MP3 · M4A · OGG · WAV · FLAC</span>
      <span class="dim" style="font-size:13px">הקובץ נשאר במכשיר שלך ולא נשלח לשום מקום</span>
      <input type="file" accept="${ACCEPT}" hidden>
    </label>
    <div class="section-title">${I.clock} שירים קודמים</div>
    <div class="recent"></div>`;
  const up = list.querySelector<HTMLElement>('.upload')!;
  const input = up.querySelector<HTMLInputElement>('input')!;
  input.addEventListener('change', () => { const f = input.files?.[0]; if (f) useFile(f); });
  up.addEventListener('dragover', (e) => { e.preventDefault(); up.classList.add('drag'); });
  up.addEventListener('dragleave', () => up.classList.remove('drag'));
  up.addEventListener('drop', (e) => { e.preventDefault(); up.classList.remove('drag'); const f = e.dataTransfer?.files?.[0]; if (f) useFile(f); });
  const rec = list.querySelector<HTMLElement>('.recent')!;
  if (!recentFiles.length) { rec.innerHTML = '<div class="empty" style="padding:16px">עוד לא שיחקת עם קובץ משלך</div>'; return; }
  rec.className = 'recent songs';
  rec.innerHTML = recentFiles.map((f, i) => {
    const ref = fileRef(f.hash, f.name, f.duration);
    const best = bestOfSong(ref.key);
    return `<button class="card song" data-i="${i}">${coverHtml(ref)}<div class="grow"><div class="t ell">${esc(ref.title)}</div>
      <div class="a">${f.duration ? `<span class="ltr">${fmtTime(f.duration)}</span> · ` : ''}${(f.size / 1048576).toFixed(1)} MB</div></div>
      <div class="side">${ring(best ? best.percent / 100 : 0, { size: 50, stroke: 5, color: 'var(--g)', inner: best ? `<small style="font-size:11px">${Math.round(best.percent)}%</small>` : `<small class="dim" style="font-size:11px">--</small>` })}</div></button>`;
  }).join('');
  rec.querySelectorAll<HTMLElement>('.song').forEach((b) => b.addEventListener('click', async () => {
    const f = recentFiles[+b.dataset.i!];
    const ref = fileRef(f.hash, f.name, f.duration);
    if (await hasAudio(ref.key)) { pick(ref); return; }
    toast('בחר שוב את הקובץ כדי לנגן אותו');
    input.click();
  }));
}

export function fileRef(hash: string, name: string, duration?: number): SongRef {
  return { key: `file:${hash}`, source: 'file', title: name.replace(/\.[a-z0-9]+$/i, ''), artist: 'הקובץ שלי', duration };
}

async function useFile(f: File): Promise<void> {
  if (!/\.(mp3|m4a|ogg|oga|wav|flac|aac|opus|webm)$/i.test(f.name) && !f.type.startsWith('audio/')) { toast('סוג קובץ לא נתמך'); return; }
  const buf = await f.arrayBuffer();
  const hash = (await hashBytes(buf)).slice(0, 24);
  const ref = fileRef(hash, f.name);
  await cacheFileAudio(ref.key, buf);
  await addRecentFile({ hash, name: f.name, size: f.size, at: Date.now() });
  pick(ref);
}
