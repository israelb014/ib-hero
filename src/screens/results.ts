import { sharePng } from '../platform/share';
import { attribution, coverHtml } from '../ui/cards';
import { esc, fmtNum, toast } from '../ui/dom';
import { I, logoSvg } from '../ui/icons';
import { ring } from '../ui/ring';
import { go } from '../ui/router';
import { DIFF_NAMES, sel } from '../ui/state';

const GRADE_COLOR: Record<string, string> = { S: '#FFD23E', A: '#3EE07A', B: '#3EA8FF', C: '#FF8A3E', D: '#FF4D5E' };

export function results(root: HTMLElement): void {
  const r = sel.result, L = sel.loaded;
  if (!r || !L) { go('home', {}, { replace: true }); return; }
  const col = GRADE_COLOR[r.grade];
  root.innerHTML = `<div class="page">
    <div class="topbar"><h1>${r.failed ? 'הקהל הלך הביתה' : 'תוצאות'}</h1><span class="chip">${DIFF_NAMES[sel.diff]}${sel.mode === 'guitar' ? ' · גיטרה' : ''}</span></div>
    <div class="card mini">${coverHtml(L.ref)}<div class="grow"><b class="ell" style="display:block">${esc(L.ref.title)}</b><span class="mute">${esc(L.ref.artist)}</span>${attribution(L.ref)}</div></div>
    <div class="results">
      <div class="res-left">
        <div style="display:grid;place-items:center" class="grade-ring">${ring(r.percent / 100, { size: 210, stroke: 14, color: col, glow: true, inner: `<div><b style="color:${col}">${r.grade}</b><br><small class="ltr">${r.percent.toFixed(1)}%</small></div>` })}</div>
        <div class="big-stars" style="margin-top:14px">${[1, 2, 3, 4, 5].map((s) => `<span class="${r.stars >= s ? 'on' : ''}" style="animation-delay:${0.3 + s * 0.12}s">${I.star}</span>`).join('')}</div>
        ${r.newBest ? '<div class="newbest" style="margin-top:12px">שיא חדש!</div>' : ''}
        <div class="mute" style="margin-top:8px;font-weight:700"><span class="ltr">+${r.xp} XP</span></div>
      </div>
      <div style="display:grid;gap:14px">
        <div class="stats">
          ${stat(I.sparkle, 'ניקוד', fmtNum(r.score), 1, 'var(--amber)')}
          ${stat(I.bolt, 'קומבו מקסימלי', String(r.maxCombo), r.total ? r.maxCombo / r.total : 0, 'var(--b)')}
          ${stat(I.music, 'תווים שנפגעו', `${r.hits}/${r.total}`, r.total ? r.hits / r.total : 0, 'var(--g)')}
          ${stat(I.clock, 'דיוק', `${Math.round(r.accuracy)}%`, r.accuracy / 100, 'var(--y)')}
        </div>
        <div class="res-btns">
          <button class="btn primary" data-a="again">${I.restart} שוב</button>
          <button class="btn" data-a="other">${I.music} שיר אחר</button>
          <button class="btn" data-a="share">${I.share} שתף</button>
        </div>
      </div>
    </div>
  </div>`;
  root.querySelector('[data-a=again]')!.addEventListener('click', () => go('game', {}, { replace: true }));
  root.querySelector('[data-a=other]')!.addEventListener('click', () => go('library', {}, { replace: true }));
  root.querySelector('[data-a=share]')!.addEventListener('click', async () => {
    try {
      const c = await resultCard();
      const out = await sharePng(c, `השגתי ${r.grade} (${Math.round(r.percent)}%) בשיר ${L.ref.title} ב-IB Hero!`);
      if (out === 'saved') toast('התמונה נשמרה');
    } catch (e) { console.warn(e); toast('השיתוף לא הצליח'); }
  });
}

function stat(icon: string, label: string, value: string, frac: number, color: string): string {
  return `<div class="card stat">${ring(frac, { size: 46, stroke: 5, color, inner: `<span style="color:${color}">${icon}</span>` })}<div><small>${label}</small><b>${value}</b></div></div>`;
}

/** 1080x1350 PNG card drawn on a canvas (logo, song, grade ring, stats). */
async function resultCard(): Promise<HTMLCanvasElement> {
  const r = sel.result!, L = sel.loaded!;
  await document.fonts.ready;
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0B0A0F';
  g.fillRect(0, 0, W, H);
  const sp = g.createRadialGradient(W / 2, 0, 20, W / 2, 0, 900);
  sp.addColorStop(0, 'rgba(255,178,62,.35)');
  sp.addColorStop(1, 'rgba(255,178,62,0)');
  g.fillStyle = sp;
  g.fillRect(0, 0, W, H);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(logoSvg().replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
  await img.decode().catch(() => undefined);
  g.drawImage(img, W / 2 - 110, 60, 220, 240);
  g.direction = 'rtl';
  g.textAlign = 'center';
  g.fillStyle = '#F4F1EA';
  g.font = '900 64px Heebo, Arial';
  g.fillText(clip(g, L.ref.title, W - 120), W / 2, 380);
  g.fillStyle = '#A49DB3';
  g.font = '700 40px Heebo, Arial';
  g.fillText(clip(g, `${L.ref.artist} · ${DIFF_NAMES[sel.diff]}`, W - 120), W / 2, 440);
  const col = GRADE_COLOR[r.grade];
  const cx = W / 2, cy = 700, rad = 190;
  g.lineWidth = 30;
  g.strokeStyle = 'rgba(255,255,255,.1)';
  g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = col;
  g.lineCap = 'round';
  g.shadowColor = col; g.shadowBlur = 30;
  g.beginPath(); g.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * r.percent / 100); g.stroke();
  g.shadowBlur = 0;
  g.fillStyle = col;
  g.font = 'italic 900 200px Heebo, Arial';
  g.fillText(r.grade, cx, cy + 60);
  g.direction = 'ltr';
  g.fillStyle = '#F4F1EA';
  g.font = '800 44px Heebo, Arial';
  g.fillText(`${r.percent.toFixed(1)}%`, cx, cy + 130);
  // stars
  for (let i = 0; i < 5; i++) drawStar(g, W / 2 + (i - 2) * 90, 970, 34, i < r.stars ? '#FFB23E' : '#3a3446');
  g.direction = 'rtl';
  const cells: [string, string][] = [['ניקוד', fmtNum(r.score)], ['קומבו מקסימלי', String(r.maxCombo)], ['תווים שנפגעו', `${r.hits}/${r.total}`], ['דיוק', `${Math.round(r.accuracy)}%`]];
  cells.forEach(([k, v], i) => {
    const x = i % 2 ? W * 0.28 : W * 0.72, y = 1080 + Math.floor(i / 2) * 110;
    g.fillStyle = '#A49DB3'; g.font = '700 32px Heebo, Arial'; g.fillText(k, x, y);
    g.fillStyle = '#F4F1EA'; g.font = '900 50px Heebo, Arial'; g.fillText(v, x, y + 56);
  });
  g.fillStyle = '#6E6780'; g.font = '700 28px Heebo, Arial';
  g.fillText('israelb014.github.io/ib-hero', W / 2, H - 30);
  return c;
}

function clip(g: CanvasRenderingContext2D, s: string, w: number): string {
  if (g.measureText(s).width <= w) return s;
  while (s.length > 1 && g.measureText(s + '…').width > w) s = s.slice(0, -1);
  return s + '…';
}

function drawStar(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}
