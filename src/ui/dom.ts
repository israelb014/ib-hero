export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
export const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];
export function h(html: string): HTMLElement {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export function fmtTime(sec?: number): string {
  if (!sec || !isFinite(sec)) return '--:--';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export const fmtNum = (n: number) => Math.round(n).toLocaleString('en-US');

let toastTimer = 0;
export function toast(msg: string, ms = 2600): void {
  let el = document.getElementById('toast');
  if (!el) { el = h('<div id="toast" role="status"></div>'); document.body.append(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el!.classList.remove('show'), ms);
}

export const LANE_COLORS = ['#3EE07A', '#FF4D5E', '#FFD23E', '#3EA8FF', '#FF8A3E'];
/** Colors for an n-lane chart (3 lanes = green/red/yellow, like the first frets). */
export const laneColors = (n: number) => LANE_COLORS.slice(0, n);
