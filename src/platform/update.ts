// Auto-update: web = service worker + "עודכן לגרסה X" toast; Android = GitHub latest release APK; desktop = electron-updater.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { esc, h, toast } from '../ui/dom';
import { I } from '../ui/icons';
import { platform, REPO, VERSION } from './platform';

export const cmpVersion = (a: string, b: string) => {
  const p = (v: string) => String(v).replace(/^v/, '').split('.').map((x) => parseInt(x, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

interface ApkUpdater { downloadAndInstall(o: { url: string }): Promise<void> }
const ApkUpdater = registerPlugin<ApkUpdater>('ApkUpdater');

export function startUpdates(): void {
  const p = platform();
  if (p === 'web') webUpdates();
  else if (p === 'android') setTimeout(androidCheck, 2500);
  else desktopUpdates();
}

function webUpdates(): void {
  const last = localStorage.getItem('ibhero-version');
  if (last && last !== VERSION && cmpVersion(VERSION, last) > 0) setTimeout(() => toast(`עודכן לגרסה ${VERSION}`, 4000), 800);
  localStorage.setItem('ibhero-version', VERSION);
  if (!('serviceWorker' in navigator) || import.meta.env.DEV || import.meta.env.MODE === 'app') return;
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).then((reg) => {
    reg.update().catch(() => undefined);
  }).catch(() => undefined);
}

function banner(text: string, btn: string, act: () => void): void {
  document.querySelector('.update-bar')?.remove();
  const el = h(`<div class="card update-bar">${I.download}<b class="grow">${esc(text)}</b><button class="btn primary">${esc(btn)}</button><button class="iconbtn" aria-label="סגור">${I.close}</button></div>`);
  el.querySelector('.btn')!.addEventListener('click', () => act());
  el.querySelector('.iconbtn')!.addEventListener('click', () => el.remove());
  document.body.append(el);
}

async function androidCheck(): Promise<void> {
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return;
    const j = await r.json();
    if (!j.tag_name || cmpVersion(j.tag_name, VERSION) <= 0) return;
    const apk = (j.assets ?? []).find((a: { name: string }) => a.name === 'IB-Hero.apk');
    if (!apk) return;
    const v = String(j.tag_name).replace(/^v/, '');
    banner(`יש גרסה חדשה (${v})`, 'עדכן', async () => {
      toast('מוריד את העדכון...', 6000);
      try { await ApkUpdater.downloadAndInstall({ url: apk.browser_download_url }); }
      catch { toast('ההורדה נכשלה'); }
    });
  } catch { /* offline */ }
  void Capacitor;
}

function desktopUpdates(): void {
  window.desktop?.onUpdate((state, version) => {
    if (state === 'downloaded') banner(`גרסה ${version} מוכנה. להתקין עכשיו?`, 'הפעל מחדש ועדכן', () => window.desktop!.installUpdate());
  });
}
