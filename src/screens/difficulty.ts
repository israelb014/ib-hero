import { DIFFICULTIES, LANES } from '../chart/types';
import { getBest, settings } from '../core/store';
import { attribution, coverHtml } from '../ui/cards';
import { esc, fmtTime, laneColors } from '../ui/dom';
import { I } from '../ui/icons';
import { back, go } from '../ui/router';
import { DIFF_DESC, DIFF_NAMES, sel, type Mode } from '../ui/state';

export function difficulty(root: HTMLElement): void {
  const L = sel.loaded;
  if (!L) { go('library', {}, { replace: true }); return; }
  const ref = L.ref;
  sel.mode = sel.wantMode;
  const paint = () => {
    root.innerHTML = `<div class="page">
      <div class="topbar"><button class="iconbtn" data-back aria-label="חזרה">${I.back}</button><h1>בחירת רמה</h1></div>
      <div class="card mini">${coverHtml(ref)}<div class="grow"><b class="ell" style="display:block;font-size:18px">${esc(ref.title)}</b>
        <span class="mute">${esc(ref.artist)} · <span class="ltr">${fmtTime(L.buffer.duration)}</span> · <span class="ltr">${Math.round(L.chart.bpm)} BPM</span></span>${attribution(ref)}</div></div>
      <div class="mode-toggle">
        <button class="pill ${sel.mode === 'arcade' ? 'on' : ''}" data-mode="arcade">${I.keyboard} ארקייד</button>
        <button class="pill ${sel.mode === 'guitar' ? 'on' : ''}" data-mode="guitar">${I.guitar} גיטרה אמיתית</button>
      </div>
      <div class="diffs">${DIFFICULTIES.map((d) => {
        const lanes = sel.mode === 'guitar' ? 6 : LANES[d];
        const best = getBest(ref.key, d, sel.mode);
        const cols = sel.mode === 'guitar' ? Array(6).fill('#C9A46A') : laneColors(lanes);
        const n = L.chart.charts[d].notes.length;
        return `<button class="card diff" data-d="${d}">
          <div class="grow"><h3>${DIFF_NAMES[d]}</h3><div class="mute" style="font-size:14px">${sel.mode === 'guitar' ? '6 מיתרים, תו בודד בכל פעם' : DIFF_DESC[d]} · <span class="ltr">${n}</span> תווים</div>
            <div class="lanes">${cols.map((c) => `<i style="color:${c}"></i>`).join('')}</div></div>
          <div style="text-align:center"><div class="stars">${[1, 2, 3, 4, 5].map((s) => `<span class="${best && best.stars >= s ? 'on' : ''}">${I.star}</span>`).join('')}</div>
            <div class="dim" style="font-size:13px;margin-top:4px">${best ? `שיא <span class="ltr">${best.score.toLocaleString('en-US')}</span>` : `${lanes} ${sel.mode === 'guitar' ? 'מיתרים' : 'מסלולים'}`}</div></div>
        </button>`;
      }).join('')}</div>
    </div>`;
    root.querySelector('[data-back]')!.addEventListener('click', () => back('library'));
    root.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => { sel.mode = sel.wantMode = b.dataset.mode as Mode; paint(); }));
    root.querySelectorAll<HTMLElement>('[data-d]').forEach((b) => b.addEventListener('click', () => {
      sel.diff = b.dataset.d as typeof sel.diff;
      if (sel.mode === 'guitar' && !settings.guitarReady) go('tuner', { then: 'game' });
      else go('game');
    }));
  };
  paint();
}
