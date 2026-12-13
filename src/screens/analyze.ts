// "מנתח את השיר": load audio, detect tempo, create notes — ring progress with an animated waveform.
import { loadSong, type Step } from '../core/loader';
import { addRecentFile, recentFiles } from '../core/store';
import { coverHtml, attribution } from '../ui/cards';
import { esc } from '../ui/dom';
import { I } from '../ui/icons';
import { ring, setRing } from '../ui/ring';
import { back, go } from '../ui/router';
import { sel } from '../ui/state';

const STEPS = ['טוען שיר', 'מזהה קצב', 'יוצר תווים'];

export function analyze(root: HTMLElement): () => void {
  const ref = sel.ref;
  if (!ref) { go('library', {}, { replace: true }); return () => undefined; }
  const ac = new AbortController();
  let alive = true;
  root.innerHTML = `<div class="page">
    <div class="topbar"><button class="iconbtn" data-back aria-label="חזרה">${I.back}</button><h1>מנתח את השיר</h1></div>
    <div class="analyze">
      <div class="card mini" style="width:min(480px,100%);margin:0">${coverHtml(ref)}<div class="grow" style="text-align:start"><b class="ell" style="display:block">${esc(ref.title)}</b><span class="mute">${esc(ref.artist)}</span>${attribution(ref)}</div></div>
      <div class="an-ring">${ring(0, { size: 230, stroke: 14, glow: true })}
        <div class="an-wave">${Array.from({ length: 11 }, (_, i) => `<i style="animation-delay:${(i * 0.09).toFixed(2)}s;animation-duration:${(0.7 + (i % 4) * 0.15).toFixed(2)}s"></i>`).join('')}</div>
        <div class="an-pct ltr">0%</div>
      </div>
      <div class="steps">${STEPS.map((s, i) => `<div class="card step" data-s="${i + 1}"><span class="dot"></span>${s}</div>`).join('')}</div>
      <p class="mute" style="max-width:420px">${ref.source === 'builtin' ? '' : 'התווים נוצרים במכשיר שלך מתוך השיר עצמו. בפעם הבאה זה יהיה מיידי.'}</p>
    </div>
  </div>`;
  root.querySelector('[data-back]')!.addEventListener('click', () => back('library'));
  const ringEl = root.querySelector('.an-ring .ring');
  const pct = root.querySelector<HTMLElement>('.an-pct')!;
  let shown = 0;
  const onStep = (step: Step, frac: number) => {
    if (!alive) return;
    const total = Math.max(shown, ((step - 1) + Math.max(0, Math.min(1, frac))) / 3);
    shown = total;
    setRing(ringEl, total);
    pct.textContent = `${Math.round(total * 100)}%`;
    root.querySelectorAll<HTMLElement>('.step').forEach((el) => {
      const s = +el.dataset.s!;
      el.classList.toggle('done', s < step || (s === step && frac >= 1));
      el.classList.toggle('on', s === step && frac < 1);
      el.querySelector('.dot')!.innerHTML = el.classList.contains('done') ? I.check : '';
    });
  };
  const t0 = performance.now();
  loadSong(ref, onStep, ac.signal).then(async (loaded) => {
    if (!alive) return;
    sel.loaded = loaded;
    console.info(`song ready in ${Math.round(performance.now() - t0)} ms`);
    if (ref.source === 'file') {
      const f = recentFiles.find((x) => `file:${x.hash}` === ref.key);
      if (f && !f.duration) { f.duration = loaded.buffer.duration; ref.duration = f.duration; await addRecentFile(f); }
    }
    onStep(3, 1);
    setTimeout(() => alive && go('difficulty', {}, { replace: true }), ref.source === 'builtin' ? 150 : 450);
  }).catch((e: Error) => {
    if (!alive) return;
    console.error(e);
    const msg = e.message === 'need-file' ? 'צריך לבחור שוב את הקובץ' : /decode|Unable|EncodingError/i.test(String(e)) ? 'לא הצלחתי לפענח את הקובץ' : 'הטעינה נכשלה. בדוק את החיבור ונסה שוב';
    root.querySelector('.analyze')!.insertAdjacentHTML('beforeend', `<div class="card notice">${I.info}<b class="grow">${msg}</b><button class="btn" data-again>${I.refresh} שוב</button></div>`);
    root.querySelector('[data-again]')?.addEventListener('click', () => go('analyze', {}, { replace: true }));
  });
  return () => { alive = false; ac.abort(); };
}
