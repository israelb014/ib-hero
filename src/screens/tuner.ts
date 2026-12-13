// "כיוון גיטרה": needle gauge, note letter, cents offset, string buttons. Also the first-time mic check.
import { NOTE_NAMES, OPEN_MIDI, STRING_NAMES } from '../chart/guitar';
import { Mic } from '../game/mic';
import { saveSettings, settings } from '../core/store';
import { I } from '../ui/icons';
import { ring, setRing } from '../ui/ring';
import { back, go } from '../ui/router';

export function tuner(root: HTMLElement, params: Record<string, unknown>): () => void {
  const then = params.then as string | undefined;
  let target = -1; // string index or -1 = auto
  let heardFrames = 0;
  root.innerHTML = `<div class="page">
    <div class="topbar"><button class="iconbtn" data-back aria-label="חזרה">${I.back}</button><h1>כיוון גיטרה</h1></div>
    <div class="tuner">
      ${then ? `<div class="card notice">${I.mic}<div class="grow" style="text-align:start"><b>בדיקת מיקרופון וכיוון</b><div class="mute" style="font-size:14px">נגן כל מיתר פתוח. כשהמיקרופון שומע אותך אפשר להתחיל.</div></div></div>` : ''}
      <svg class="gauge" viewBox="0 0 400 230">
        <defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#FF4D5E"/><stop offset=".4" stop-color="#FFD23E"/><stop offset=".5" stop-color="#3EE07A"/><stop offset=".6" stop-color="#FFD23E"/><stop offset="1" stop-color="#FF4D5E"/></linearGradient></defs>
        <path d="M30 210 A170 170 0 0 1 370 210" fill="none" stroke="url(#gg)" stroke-width="16" stroke-linecap="round" opacity=".85"/>
        ${Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1 - i / 10); const r1 = 150, r2 = i % 5 ? 140 : 130; return `<line x1="${200 + Math.cos(a) * r1}" y1="${210 - Math.sin(a) * r1}" x2="${200 + Math.cos(a) * r2}" y2="${210 - Math.sin(a) * r2}" stroke="#6E6780" stroke-width="3"/>`; }).join('')}
        <g class="needle"><line x1="200" y1="210" x2="200" y2="60" stroke="#F4F1EA" stroke-width="5" stroke-linecap="round"/><circle cx="200" cy="210" r="12" fill="#FFB23E"/></g>
      </svg>
      <div class="tnote">-</div>
      <div class="tcents">0 cents</div>
      <div class="strings">${STRING_NAMES.map((s, i) => `<button data-s="${i}">${s}</button>`).join('')}</div>
      <div class="row">${ring(0, { size: 64, stroke: 6, cls: 'lvl', inner: I.mic })}<span class="mute status">מקשיב...</span></div>
      ${then ? `<button class="btn primary go" disabled>${I.play} התחל לנגן</button>` : ''}
    </div>
  </div>`;
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  $('[data-back]').addEventListener('click', () => back('home'));
  root.querySelectorAll<HTMLElement>('[data-s]').forEach((b) => b.addEventListener('click', () => {
    target = target === +b.dataset.s! ? -1 : +b.dataset.s!;
    root.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', +(x as HTMLElement).dataset.s! === target));
  }));
  $('.go')?.addEventListener('click', () => { settings.guitarReady = true; saveSettings(); go(then!, {}, { replace: true }); });
  const mic = new Mic();
  let raf = 0;
  let smooth = 0;
  mic.start().then(() => {
    const loop = () => {
      const r = mic.read();
      setRing(root.querySelector('.lvl'), r.level);
      if (r.freq > 0) {
        let midi = 69 + 12 * Math.log2(r.freq / 440);
        let ref: number;
        if (target >= 0) { ref = OPEN_MIDI[target]; while (midi - ref > 6) midi -= 12; while (ref - midi > 6) midi += 12; }
        else ref = Math.round(midi);
        const cents = Math.max(-50, Math.min(50, (midi - ref) * 100));
        smooth = smooth * 0.7 + cents * 0.3;
        $<SVGGElement>('.needle').style.transform = `rotate(${smooth * 1.6}deg)`;
        const note = $('.tnote');
        note.textContent = NOTE_NAMES[((Math.round(ref) % 12) + 12) % 12];
        note.classList.toggle('ok', Math.abs(smooth) < 6);
        $('.tcents').textContent = `${smooth > 0 ? '+' : ''}${Math.round(smooth)} cents`;
        if (++heardFrames > 20) { $('.status').textContent = 'המיקרופון שומע אותך'; ($('.go') as HTMLButtonElement | null)?.removeAttribute('disabled'); }
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
  }).catch(() => { $('.status').textContent = 'אין גישה למיקרופון. אשר הרשאה ונסה שוב.'; });
  return () => { cancelAnimationFrame(raf); mic.stop(); };
}
