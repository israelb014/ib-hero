import { levelInfo, profile } from '../core/store';
import { builtinRefs } from '../sources/builtin';
import { esc } from '../ui/dom';
import { I } from '../ui/icons';
import { ring } from '../ui/ring';
import { go } from '../ui/router';
import { DIFF_NAMES } from '../ui/state';

export function profileScreen(root: HTMLElement): void {
  const L = levelInfo();
  const names = new Map(builtinRefs().map((r) => [r.key, r.title]));
  const bests = Object.entries(profile.best).sort((a, b) => b[1].at - a[1].at).slice(0, 30);
  root.innerHTML = `<div class="page">
    <div class="topbar"><h1>פרופיל</h1><button class="iconbtn" data-set aria-label="הגדרות">${I.settings}</button></div>
    <div class="card prof-head">${ring(L.into / Math.max(1, L.need), { size: 120, stroke: 10, glow: true, inner: `<div><small class="mute">רמה</small><br><b>${L.level}</b></div>` })}
      <div><h2>גיבור הבמה</h2><div class="mute"><span class="ltr">${Math.round(profile.xp).toLocaleString('en-US')}</span> XP · <span class="ltr">${profile.played}</span> שירים</div>
      <div class="dim" style="font-size:14px">עוד <span class="ltr">${L.need - L.into}</span> XP לרמה הבאה</div></div></div>
    <div class="section-title">${I.star} שיאים</div>
    <div class="songs">${bests.length ? bests.map(([k, b]) => {
      const [song, d, mode] = k.split('|');
      const title = names.get(song) ?? song.replace(/^(ia|cc|file):/, '').split('/').pop();
      return `<div class="card best-row">${ring(b.percent / 100, { size: 50, stroke: 5, color: 'var(--g)', inner: `<b style="font-size:16px">${b.grade}</b>` })}
        <div class="grow"><b class="ell" style="display:block">${esc(title)}</b><span class="mute" style="font-size:13px">${DIFF_NAMES[d as keyof typeof DIFF_NAMES] ?? d}${mode === 'guitar' ? ' · גיטרה' : ''} · <span class="ltr">${b.score.toLocaleString('en-US')}</span></span></div></div>`;
    }).join('') : '<div class="empty">עוד אין שיאים. בוא נשחק!</div>'}</div>
  </div>`;
  root.querySelector('[data-set]')!.addEventListener('click', () => go('settings'));
}
