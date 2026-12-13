import '@fontsource/heebo/400.css';
import '@fontsource/heebo/600.css';
import '@fontsource/heebo/700.css';
import '@fontsource/heebo/800.css';
import '@fontsource/heebo/900.css';
import './ui/style.css';
import { loadStore, settings } from './core/store';
import { I, logoSvg } from './ui/icons';
import { go, register } from './ui/router';
import { home } from './screens/home';
import { library } from './screens/library';
import { analyze } from './screens/analyze';
import { difficulty } from './screens/difficulty';
import { game } from './screens/game';
import { results } from './screens/results';
import { settingsScreen } from './screens/settings';
import { tuner } from './screens/tuner';
import { profileScreen } from './screens/profile';
import { startUpdates } from './platform/update';

register('home', home);
register('library', library, { nav: 'library' });
register('search', (r, p) => library(r, { ...p, focus: true }), { nav: 'search' });
register('myfiles', (r) => library(r, { tab: 'files' }), { nav: 'library' });
register('analyze', analyze, { nav: 'library' });
register('difficulty', difficulty, { nav: 'library' });
register('game', game, { full: true });
register('results', results, { nav: 'library' });
register('settings', settingsScreen, { nav: 'profile' });
register('tuner', tuner, { nav: 'profile' });
register('profile', profileScreen);

async function boot() {
  document.documentElement.lang = 'he';
  document.documentElement.dir = 'rtl';
  await loadStore();
  document.body.classList.toggle('fx-low', settings.fx === 'low');
  const app = document.getElementById('app')!;
  app.innerHTML = `<nav id="nav">
      <span class="nav-logo" style="display:none">${logoSvg('nav-logo')}</span>
      <button data-go="home">${I.home}בית</button>
      <button data-go="search">${I.search}חיפוש</button>
      <button data-go="library">${I.library}ספרייה</button>
      <button data-go="profile">${I.user}פרופיל</button>
    </nav><main id="screen"></main>`;
  if (matchMedia('(min-width: 900px)').matches) (app.querySelector('.nav-logo') as HTMLElement).style.display = 'block';
  app.querySelectorAll<HTMLElement>('#nav [data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go!, b.dataset.go === 'library' ? { tab: 'builtin' } : {})));
  // first user gesture unlocks audio
  const unlock = () => { import('./game/audio').then((m) => m.audioCtx()); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  // external links inside the app (attribution) open in the system browser
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[data-ext]');
    if (a && window.desktop) { e.preventDefault(); window.desktop.openExternal(a.href); }
  });
  go('home', {}, { replace: true });
  startUpdates();
}
boot();
