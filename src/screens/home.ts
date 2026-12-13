import { levelInfo, profile } from '../core/store';
import { go } from '../ui/router';
import { I, logoSvg } from '../ui/icons';
import { ring } from '../ui/ring';
import { sel } from '../ui/state';

export function levelRing(size = 58): string {
  const L = levelInfo();
  return ring(L.into / Math.max(1, L.need), { size, stroke: 5, glow: true, inner: `<div><small>רמה</small><b>${L.level}</b></div>` });
}

export function home(root: HTMLElement): void {
  root.innerHTML = `<div class="page">
    <div class="home-top">
      <div class="lvl" title="ניסיון">${levelRing()}<div><b>${profile.played ? 'ברוך שובך' : 'שלום, גיבור'}</b><div class="mute" style="font-size:13px">${Math.round(profile.xp).toLocaleString('en-US')} XP</div></div></div>
      <button class="iconbtn" data-go="settings" aria-label="הגדרות">${I.settings}</button>
    </div>
    <div class="home-hero">
      <div class="logo-wrap">${logoSvg()}</div>
      <p>נגן על המקלדת, במסך, בשלט או בגיטרה אמיתית</p>
      <button class="btn primary play-big" data-go="library">${I.play} שחק</button>
    </div>
    <div class="menu-list">
      ${item('library', I.globe, '#3EA8FF', 'שירים חופשיים', 'אלפי שירים ברישיון Creative Commons')}
      ${item('myfiles', I.folder, '#3EE07A', 'השירים שלי', 'קובץ מהמכשיר הופך לשלב')}
      ${item('guitar', I.guitar, '#FF8A3E', 'מצב גיטרה אמיתית', 'מנגנים בגיטרה מול המיקרופון')}
      ${item('settings', I.settings, '#A49DB3', 'הגדרות', 'מקשים, כיול השהיה, שמע')}
    </div>
  </div>`;
  root.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => b.addEventListener('click', () => {
    const t = b.dataset.go!;
    if (t === 'guitar') { sel.wantMode = 'guitar'; go('library', { tab: 'builtin' }); return; }
    sel.wantMode = 'arcade';
    go(t, t === 'library' && b.classList.contains('menu-item') ? { tab: 'archive' } : {});
  }));
}

function item(goTo: string, icon: string, color: string, title: string, sub: string): string {
  return `<button class="card menu-item" data-go="${goTo}">
    <span class="mi-ic" style="background:color-mix(in srgb, ${color} 16%, transparent);color:${color}">${icon}</span>
    <span class="grow"><b>${title}</b><small>${sub}</small></span>${I.back}
  </button>`;
}
