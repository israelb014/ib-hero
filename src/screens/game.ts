// Gameplay screen (arcade + real guitar). AudioContext time drives everything.
import { LANES, type Note } from '../chart/types';
import { NOTE_NAMES } from '../chart/guitar';
import { applyVolumes, audioCtx, sfx, SongPlayer } from '../game/audio';
import { Highway } from '../game/highway';
import { attachInput } from '../game/input';
import { Mic } from '../game/mic';
import { multiplierFor, Scorer, STAR_MIN, type Judgement } from '../game/scoring';
import { bestKey, getBest, profile, saveProfile, saveSettings, settings } from '../core/store';
import { esc, fmtNum, laneColors, toast } from '../ui/dom';
import { I } from '../ui/icons';
import { ring, setRing } from '../ui/ring';
import { go } from '../ui/router';
import { DIFF_NAMES, sel } from '../ui/state';
import { keyLabel } from '../game/input';

declare global { interface Window { __ibhero?: Record<string, unknown> } }

/** Guitar mode plays single notes on 6 strings: one note per time, lane = string. */
function guitarNotes(notes: Note[]): Note[] {
  const out: Note[] = [];
  for (const n of notes) {
    if (out.length && Math.abs(out[out.length - 1].t - n.t) < 1e-4) continue;
    if (out.length && n.t - out[out.length - 1].t < 0.16) continue;
    out.push({ ...n, lane: n.str, dur: 0, star: n.star });
  }
  return out;
}

export function game(root: HTMLElement): () => void {
  const L = sel.loaded;
  if (!L) { go('home', {}, { replace: true }); return () => undefined; }
  const guitar = sel.mode === 'guitar';
  const diff = sel.diff;
  const base = L.chart.charts[diff];
  const chart = guitar ? { ...base, lanes: 6, notes: guitarNotes(base.notes) } : base;
  const lanes = chart.lanes;
  const canFail = (diff === 'hard' || diff === 'champion') && !settings.noFail;
  const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  const cols = laneColors(Math.min(lanes, 5));

  root.innerHTML = `<div class="game ${settings.fx === 'low' ? 'fx-low' : ''}">
    <canvas class="gl"></canvas>
    <div class="stagelight"></div>
    <div class="hud">
      <div class="hud-top">
        <div class="hud-song">${ring(0, { size: 44, stroke: 4, cls: 'prog', inner: '<span class="ltr">0%</span>' })}<div class="grow" style="min-width:0"><div class="t ell">${esc(L.ref.title)}</div><div class="a ell">${esc(L.ref.artist)} · ${DIFF_NAMES[diff]}</div></div></div>
        <div class="hud-btns"><button class="iconbtn" data-act="settings" aria-label="הגדרות">${I.settings}</button><button class="iconbtn" data-act="pause" aria-label="השהה">${I.pause}</button></div>
      </div>
      <div class="hud-score"><b class="score">0</b><small>ניקוד</small></div>
      <div class="combo"><div class="mult x1">x1</div><div class="cnum">0</div><small>קומבו</small></div>
      <div class="acc">${ring(1, { size: 70, stroke: 6, color: 'var(--g)', cls: 'accr', inner: '<span class="ltr">100%</span>' })}<div class="dim" style="font-size:11px;font-weight:800;margin-top:2px">דיוק</div>
        ${ring(0.6, { size: 52, stroke: 5, color: 'var(--y)', cls: 'crowd', inner: I.crowd })}<div class="dim" style="font-size:11px;font-weight:800;margin-top:2px">קהל</div></div>
      <div class="spmeter"><i style="height:0%"></i></div><div class="spmeter-l">כוח במה</div>
      ${!guitar && touch ? `<div class="touchpad">${Array.from({ length: lanes }, (_, l) => `<button class="tbtn" data-lane="${l}" style="--c:${cols[l]}" aria-label="מסלול ${l + 1}"></button>`).join('')}</div>` : ''}
      ${!guitar ? `<div class="keyhints">${Array.from({ length: lanes }, (_, l) => `<span style="--c:${cols[l]}">${keyLabel(settings.keys[l])}</span>`).join('')}</div>` : ''}
      ${guitar ? `<div class="gpanel"><div class="card heard"><small>שמעתי</small><b><span class="hn">-</span><span class="hk"></span></b></div>${ring(0, { size: 64, stroke: 6, cls: 'micring', inner: I.mic })}</div>` : ''}
    </div>
    <div class="countdown"></div>
  </div>`;

  const g = root.querySelector<HTMLElement>('.game')!;
  const canvas = root.querySelector<HTMLCanvasElement>('canvas')!;
  const hw = new Highway(canvas, { lanes, guitar, fx: settings.fx, speed: settings.speed * (diff === 'champion' ? 1.25 : diff === 'easy' ? 0.9 : 1) });
  hw.setChart(chart.notes, L.chart.beats);
  const player = new SongPlayer(L.buffer);
  const n = chart.notes.length;
  const hitArr = new Uint8Array(n), missArr = new Uint8Array(n), holdArr = new Uint8Array(n);
  const pressed: boolean[] = new Array(lanes).fill(false);
  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const scoreEl = $('.score'), multEl = $('.mult'), comboEl = $('.cnum'), spEl = $<HTMLElement>('.spmeter i'), spBox = $('.spmeter');
  const light = $('.stagelight');
  let paused = false, ended = false, failedShown = false;
  let raf = 0;
  let mic: Mic | null = null;

  const burst = (lane: number, j: Judgement | 'miss') => {
    if (settings.fx === 'low' && j === 'good') return;
    const p = hw.lanePixel(Math.max(0, Math.min(lanes - 1, lane)));
    const el = document.createElement('div');
    el.className = `burst ${j}`;
    el.textContent = j === 'perfect' ? 'מושלם!' : j === 'good' ? 'טוב' : 'פספוס';
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y - p.size * 1.2}px`;
    g.append(el);
    setTimeout(() => el.remove(), 600);
  };

  const scorer = new Scorer(chart, canFail, {
    onHit: (i, note, j) => { hitArr[i] = 1; hw.flash(note.lane, player.visualTime()); burst(note.lane, j); },
    onMiss: (i, note) => { missArr[i] = 1; sfx('miss'); if (settings.fx === 'high') burst(note.lane, 'miss'); },
    onPhrase: (ok) => { if (ok) { sfx('star'); toast('כוח במה +25%', 1200); } },
    onStarStart: () => { light.classList.add('on'); sfx('star'); },
    onStarEnd: () => light.classList.remove('on'),
    onFail: () => fail(),
  });

  // ---- input ----
  const tNow = (perf?: number) => player.songTime(perf);
  const down = (lane: number, perf: number) => {
    if (paused || ended) return;
    pressed[lane] = true;
    setKey(lane, true);
    scorer.press(lane, tNow(perf));
  };
  const up = (lane: number, perf: number) => {
    pressed[lane] = false;
    setKey(lane, false);
    scorer.release(lane, tNow(perf));
  };
  const keyEls = [...root.querySelectorAll<HTMLElement>('.keyhints span')];
  const tEls = [...root.querySelectorAll<HTMLElement>('.tbtn')];
  const setKey = (l: number, d: boolean) => { keyEls[l]?.classList.toggle('down', d); tEls[l]?.classList.toggle('down', d); };
  const star = () => { if (!paused && !ended && scorer.activateStar(tNow())) navigator.vibrate?.(40); };
  const detach = guitar ? () => undefined : attachInput({ down, up, star, pause: () => (paused ? resume() : pause()) }, lanes);
  let detachGuitarKeys = () => {};
  if (guitar) {
    const k = (e: KeyboardEvent) => { if (e.code === 'Escape') { paused ? resume() : pause(); } else if (e.code === settings.starKey) star(); };
    window.addEventListener('keydown', k);
    detachGuitarKeys = () => window.removeEventListener('keydown', k);
  }
  // multi-touch on the round buttons (pointer events give one pointer per finger)
  const touchOwner = new Map<number, number>();
  tEls.forEach((b) => {
    const l = +b.dataset.lane!;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); touchOwner.set(e.pointerId, l); down(l, e.timeStamp); });
    const rel = (e: PointerEvent) => { if (touchOwner.get(e.pointerId) === l) { touchOwner.delete(e.pointerId); up(l, e.timeStamp); } };
    b.addEventListener('pointerup', rel);
    b.addEventListener('pointercancel', rel);
  });
  // tapping the stage (not a button) activates star power on touch screens
  g.addEventListener('pointerdown', (e) => { if (touch && (e.target as HTMLElement).classList.contains('gl')) star(); });
  root.querySelector('[data-act=pause]')!.addEventListener('click', () => pause());
  root.querySelector('[data-act=settings]')!.addEventListener('click', () => pause(true));
  const onVis = () => { if (document.hidden) pause(); };
  document.addEventListener('visibilitychange', onVis);
  const onResize = () => { hw.resize(); placeTouch(); };
  window.addEventListener('resize', onResize);

  const placeTouch = () => {
    if (!tEls.length) return;
    const pad = $('.touchpad');
    // put the round buttons on the hit line, centered on each lane (overlapping lanes shrink)
    const ps = Array.from({ length: lanes }, (_, l) => hw.lanePixel(l));
    const gap = lanes > 1 ? ps[1].x - ps[0].x : 100;
    const size = Math.max(54, Math.min(96, gap * 0.92));
    pad.style.position = 'absolute';
    pad.style.inset = '0';
    pad.style.bottom = 'auto';
    pad.style.pointerEvents = 'none';
    tEls.forEach((b, l) => {
      b.style.position = 'absolute';
      b.style.width = b.style.height = `${size}px`;
      b.style.left = `${ps[l].x - size / 2}px`;
      b.style.top = `${Math.min(ps[l].y - size / 2, window.innerHeight - size - 4)}px`;
      b.style.pointerEvents = 'auto';
    });
  };
  placeTouch();

  // ---- guitar mic ----
  const heardBox = guitar ? $('.heard') : null;
  let lastPc = -1, lastHitAt = -1, lastLevel = 0;
  const micRing = guitar ? root.querySelector('.micring') : null;
  if (guitar) {
    mic = new Mic();
    mic.start().catch(() => { toast('אין גישה למיקרופון'); });
  }
  const guitarFrame = (t: number) => {
    if (!mic) return;
    const r = mic.read();
    setRing(micRing, r.level);
    if (r.pc < 0) { lastLevel = r.level; return; }
    const attack = r.level - lastLevel > 0.12;
    lastLevel = r.level;
    $('.hn').textContent = NOTE_NAMES[r.pc];
    if (r.pc !== lastPc || attack || t - lastHitAt > 0.25) {
      const i = scorer.pressPitch(r.pc, t);
      if (i >= 0) {
        lastHitAt = t;
        heardBox!.className = 'card heard ok';
        $('.hk').innerHTML = I.check;
      } else {
        const want = chart.notes.find((x, k) => !hitArr[k] && !missArr[k] && Math.abs(x.t - t) < 0.15);
        if (want) { heardBox!.className = 'card heard bad'; $('.hk').innerHTML = I.x; }
      }
      lastPc = r.pc;
    }
  };

  // ---- HUD ----
  let lastScore = -1, lastCombo = -1, lastMult = '';
  const progEl = root.querySelector('.prog');
  const accEl = root.querySelector('.accr');
  const crowdEl = root.querySelector('.crowd');
  const hud = (t: number) => {
    const s = Math.round(scorer.score);
    if (s !== lastScore) { scoreEl.textContent = fmtNum(s); lastScore = s; }
    if (scorer.combo !== lastCombo) { comboEl.textContent = String(scorer.combo); lastCombo = scorer.combo; }
    const sp = scorer.starActive(t);
    const m = multiplierFor(scorer.combo) * (sp ? 2 : 1);
    const mk = `${m}${sp}`;
    if (mk !== lastMult) {
      multEl.textContent = `x${m}`;
      multEl.className = `mult x${Math.min(4, multiplierFor(scorer.combo))} ${sp ? 'sp' : ''}`;
      lastMult = mk;
      g.querySelector('.combo')!.animate([{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 220 });
    }
    const judged = scorer.perfects + scorer.goods + scorer.misses;
    const acc = judged ? (scorer.perfects + scorer.goods) / judged : 1;
    setRing(accEl, acc, acc > 0.9 ? 'var(--g)' : acc > 0.7 ? 'var(--y)' : 'var(--r)');
    accEl!.querySelector('.ring-in')!.innerHTML = `<span class="ltr">${Math.round(acc * 100)}%</span>`;
    setRing(crowdEl, scorer.crowd, scorer.crowd > 0.5 ? 'var(--g)' : scorer.crowd > 0.25 ? 'var(--y)' : 'var(--r)');
    const spLeft = sp ? (scorer.starUntil - t) / 8 : 0;
    spEl.style.height = `${Math.round((sp ? Math.max(spLeft * 0.5, 0) + scorer.star : scorer.star) * 100)}%`;
    spBox.classList.toggle('ready', scorer.star >= STAR_MIN && !sp);
    const prog = Math.max(0, Math.min(1, t / player.duration));
    setRing(progEl, prog);
    progEl!.querySelector('.ring-in')!.innerHTML = `<span class="ltr" style="font-size:11px">${Math.round(prog * 100)}%</span>`;
  };

  // ---- loop ----
  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (paused) return;
    const t = player.songTime();
    if (guitar) guitarFrame(t);
    scorer.update(t);
    for (let i = 0; i < n; i++) holdArr[i] = scorer.st[i].holding ? 1 : 0;
    hw.render({ now: player.visualTime(), hit: hitArr, missed: missArr, holding: holdArr, pressed, star: scorer.starActive(t) });
    hud(t);
    if (!ended && ((t > player.duration + 0.4) || (scorer.done && t > (chart.notes[n - 1]?.t ?? 0) + 2 && t > player.duration - 0.5))) finish();
  };

  // ---- countdown + start ----
  const LEAD = 3;
  applyVolumes();
  audioCtx();
  player.play(LEAD);
  const cd = $('.countdown');
  [3, 2, 1].forEach((k, i) => setTimeout(() => { if (!ended && !paused) cd.innerHTML = `<span>${k}</span>`; }, i * 1000 + 50));
  setTimeout(() => { cd.innerHTML = ''; }, 3100);
  raf = requestAnimationFrame(frame);

  // test hook for the automated E2E player
  window.__ibhero = { songTime: () => player.songTime(), notes: chart.notes, lanes, keys: settings.keys.slice(0, lanes), scorer, drawn: () => hw.drawnCount };
  (window as unknown as { __ibFinish?: () => void }).__ibFinish = () => finish();

  // ---- pause / finish ----
  let overlay: HTMLElement | null = null;
  function pause(withSettings = false) {
    if (ended || paused) return;
    paused = true;
    player.pause();
    for (let l = 0; l < lanes; l++) if (pressed[l]) up(l, performance.now());
    overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.innerHTML = `<div class="pausebox">
      <h2>הפסקה</h2>
      <button class="btn primary" data-p="resume">${I.play} המשך</button>
      <button class="btn" data-p="restart">${I.restart} התחל מחדש</button>
      <button class="btn" data-p="settings">${I.settings} הגדרות</button>
      <div class="card set-card quick" style="text-align:start;display:${withSettings ? 'block' : 'none'}">
        ${slider('musicVol', 'עוצמת שיר', 0, 1, 0.05)}
        ${slider('sfxVol', 'עוצמת אפקטים', 0, 1, 0.05)}
        ${slider('audioOffset', 'השהיית שמע (ms)', -200, 300, 5)}
      </div>
      <button class="btn ghost" data-p="exit">${I.exit} יציאה</button>
    </div>`;
    g.append(overlay);
    overlay.querySelectorAll<HTMLInputElement>('input[type=range]').forEach((inp) => {
      const k = inp.dataset.k as 'musicVol' | 'sfxVol' | 'audioOffset';
      const upd = () => { (settings[k] as number) = +inp.value; inp.style.setProperty('--p', `${((+inp.value - +inp.min) / (+inp.max - +inp.min)) * 100}%`); inp.previousElementSibling!.querySelector('b')!.textContent = inp.value; applyVolumes(); };
      inp.addEventListener('input', upd);
      inp.addEventListener('change', () => saveSettings());
      upd();
    });
    overlay.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.p;
      if (a === 'resume') resume();
      else if (a === 'restart') { ended = true; player.stop().then(() => go('game', {}, { replace: true })); }
      else if (a === 'settings') { const q = overlay!.querySelector<HTMLElement>('.quick')!; q.style.display = q.style.display === 'none' ? 'block' : 'none'; }
      else { ended = true; player.stop().then(() => go('difficulty', {}, { replace: true })); }
    }));
  }
  function resume() {
    if (!paused || ended) return;
    overlay?.remove();
    overlay = null;
    player.resume().then(() => { paused = false; });
  }
  function fail() {
    if (failedShown) return;
    failedShown = true;
    ended = true;
    sfx('fail');
    g.insertAdjacentHTML('beforeend', `<div class="failbox"><div style="text-align:center">${ring(0, { size: 120, stroke: 10, color: 'var(--r)', inner: I.crowd })}<h2>הקהל הלך הביתה</h2></div></div>`);
    setTimeout(() => player.stop().then(() => results(true)), 2600);
  }
  function finish() {
    if (ended) return;
    ended = true;
    player.stop().then(() => results(false));
  }
  function results(failed: boolean) {
    const s = scorer.summary();
    if (failed) { s.failed = true; s.grade = 'D'; s.stars = 1; }
    const key = bestKey(L!.ref.key, diff, sel.mode);
    const prev = getBest(L!.ref.key, diff, sel.mode);
    const newBest = !failed && (!prev || s.score > prev.score);
    if (newBest) profile.best[key] = { score: s.score, stars: s.stars, percent: s.percent, grade: s.grade, at: Date.now() };
    const xp = Math.round(s.score / 40 + (failed ? 0 : 50));
    profile.xp += xp;
    profile.played++;
    saveProfile();
    sel.result = { ...s, newBest, xp };
    go('results', {}, { replace: true });
  }

  return () => {
    ended = true;
    cancelAnimationFrame(raf);
    detach();
    detachGuitarKeys();
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('resize', onResize);
    player.stop();
    mic?.stop();
    hw.dispose();
    delete window.__ibhero;
    delete (window as unknown as { __ibFinish?: () => void }).__ibFinish;
  };
}

function slider(k: string, label: string, min: number, max: number, step: number): string {
  const v = (settings as unknown as Record<string, number>)[k];
  return `<div class="set-row"><span>${label}</span><b class="ltr">${v}</b></div><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}">`;
}

export const lanesFor = (d: keyof typeof LANES) => LANES[d];
