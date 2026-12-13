// Download page (root of GitHub Pages).
import '@fontsource/heebo/400.css';
import '@fontsource/heebo/700.css';
import '@fontsource/heebo/800.css';
import '@fontsource/heebo/900.css';
import './download.css';
import { I, logoSvg } from './ui/icons';
import { LANE_COLORS } from './ui/dom';

declare const __APP_VERSION__: string;
const REL = 'https://github.com/israelb014/ib-hero/releases/latest/download/';
const win = `<svg class="ic" viewBox="0 0 24 24" fill="currentColor"><path d="M3 5.5 10 4.5v7H3zM11 4.4 21 3v8.5H11zM3 12.5h7v7l-7-1zM11 12.5h10V21l-10-1.4z"/></svg>`;
const tux = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c-2.5 0-3.5 2-3.5 4.5 0 1.5-.5 2.5-1.5 4S5 15 5.5 17"/><path d="M12 3c2.5 0 3.5 2 3.5 4.5 0 1.5.5 2.5 1.5 4s2 3.5 1.5 5.5"/><path d="M6 18.5c1.5 1.5 3.5 2.5 6 2.5s4.5-1 6-2.5"/><circle cx="10.5" cy="7.5" r=".7" fill="currentColor"/><circle cx="13.5" cy="7.5" r=".7" fill="currentColor"/></svg>`;
const droid = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 11a7 7 0 0 1 14 0v7H5z"/><path d="M7 4.5 8.5 7M17 4.5 15.5 7"/><circle cx="9.5" cy="10" r=".6" fill="currentColor"/><circle cx="14.5" cy="10" r=".6" fill="currentColor"/><path d="M3 12v4M21 12v4M9 18v3M15 18v3"/></svg>`;

const lanes = LANE_COLORS.map((c, i) => `<i style="--c:${c};animation-delay:${i * 0.35}s"></i>`).join('');
document.getElementById('dl')!.innerHTML = `
<header class="hero">
  <div class="logo-wrap">${logoSvg()}</div>
  <h1>IB Hero</h1>
  <p class="lead">משחק קצב בסגנון גיטרה, כולו בעברית. אלפי שירים חופשיים, השירים שלך מהמכשיר, או גיטרה אמיתית מול המיקרופון.</p>
  <a class="btn primary big" href="play/">${I.play} שחק בדפדפן</a>
  <div class="ver">גרסה <span class="ltr" id="ver">${__APP_VERSION__}</span></div>
</header>
<section class="shot" aria-hidden="true">
  <div class="stage"><div class="hwy">${lanes}<div class="hit">${LANE_COLORS.map((c) => `<b style="--c:${c}"></b>`).join('')}</div></div>
  <div class="mult">x4</div><div class="score ltr">128,450</div></div>
</section>
<section class="grid">
  <a class="card dl" href="${REL}IB-Hero-Setup.exe">${win}<div><b>Windows</b><small>IB-Hero-Setup.exe</small></div>${I.download}</a>
  <a class="card dl" href="${REL}IB-Hero.AppImage">${tux}<div><b>Linux AppImage</b><small>IB-Hero.AppImage</small></div>${I.download}</a>
  <a class="card dl" href="${REL}IB-Hero.deb">${tux}<div><b>Linux .deb</b><small>IB-Hero.deb</small></div>${I.download}</a>
  <a class="card dl" href="${REL}IB-Hero.apk">${droid}<div><b>Android APK</b><small>IB-Hero.apk</small></div>${I.download}</a>
</section>
<section class="notes">
  <div class="card note"><h3>${droid} התקנה ב-Android</h3><p>אחרי ההורדה פתחו את הקובץ. אם מופיעה אזהרה, צריך לאשר התקנה ממקור לא ידוע (הגדרות ← אבטחה ← "לאשר התקנה ממקור לא ידוע" לדפדפן), ואז להתקין. עדכונים יגיעו מתוך המשחק.</p></div>
  <div class="card note"><h3>${win} התקנה ב-Windows</h3><p>אם Windows SmartScreen מציג "Windows protected your PC", לחצו על "מידע נוסף ← הפעל בכל זאת" (More info ← Run anyway). המשחק מתעדכן לבד ברקע.</p></div>
  <div class="card note"><h3>${I.info} מה יש במשחק</h3><p>5 שירי בית מקוריים, חיפוש ב-Internet Archive וב-ccMixter (רישיונות Creative Commons עם קרדיט מלא לאמנים), יצירת תווים אוטומטית מכל קובץ, 4 רמות קושי, מקלדת, מסך מגע, שלט PS5 וגיטרה אמיתית. בלי חשבונות, בלי פרסומות.</p></div>
</section>
<footer>IB Hero · <a href="https://github.com/israelb014/ib-hero">קוד מקור</a></footer>`;

fetch('https://api.github.com/repos/israelb014/ib-hero/releases/latest').then((r) => (r.ok ? r.json() : null)).then((j) => {
  if (j?.tag_name) document.getElementById('ver')!.textContent = String(j.tag_name).replace(/^v/, '');
}).catch(() => undefined);
