// Minimal screen router with history support (Android back button / browser back).
export type ScreenFn = (root: HTMLElement, params: Record<string, unknown>) => void | (() => void);
const screens: Record<string, { fn: ScreenFn; nav?: string; full?: boolean }> = {};
let cleanup: (() => void) | void;
let current = '';
let depth = 0;

export function register(name: string, fn: ScreenFn, opts: { nav?: string; full?: boolean } = {}): void {
  screens[name] = { fn, ...opts };
}

export function currentScreen(): string { return current; }

export function go(name: string, params: Record<string, unknown> = {}, o: { replace?: boolean } = {}): void {
  if (o.replace || !current) history.replaceState({ name, depth }, '');
  else history.pushState({ name, depth: ++depth }, '');
  pendingParams.set(depth, params);
  show(name, params);
}
const pendingParams = new Map<number, Record<string, unknown>>();

export function back(fallback = 'home'): void {
  if (depth > 0) history.back();
  else go(fallback, {}, { replace: true });
}

function show(name: string, params: Record<string, unknown>): void {
  const s = screens[name] ?? screens.home;
  try { if (typeof cleanup === 'function') cleanup(); } catch (e) { console.error(e); }
  cleanup = undefined;
  current = name;
  const root = document.getElementById('screen')!;
  root.className = s.full ? 'full' : '';
  root.innerHTML = '';
  root.scrollTop = 0;
  const nav = document.getElementById('nav')!;
  nav.classList.toggle('hide', !!s.full);
  document.getElementById('app')!.classList.toggle('has-nav', !s.full);
  nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.go === (s.nav ?? name)));
  cleanup = s.fn(root, params);
}

window.addEventListener('popstate', (e) => {
  const st = e.state as { name: string; depth: number } | null;
  if (!st) { show('home', {}); depth = 0; return; }
  // screens that must not be re-entered by "back" (game in progress, analysis) fall back to home
  const name = ['game', 'analyze', 'results'].includes(st.name) ? 'home' : st.name;
  depth = st.depth;
  show(name, pendingParams.get(st.depth) ?? {});
});
