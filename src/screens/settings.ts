import { applyVolumes, audioCtx, heardCtxTime, scheduleTick } from '../game/audio';
import { keyLabel, onPadButton, padLabel } from '../game/input';
import { listMics, Mic } from '../game/mic';
import { DEFAULT_SETTINGS, saveSettings, settings, type Settings } from '../core/store';
import { cacheBytes } from '../core/cache';
import { VERSION } from '../platform/platform';
import { LANE_COLORS, toast } from '../ui/dom';
import { I } from '../ui/icons';
import { ring, setRing } from '../ui/ring';
import { back, go } from '../ui/router';

export function settingsScreen(root: HTMLElement): () => void {
  let mic: Mic | null = null;
  let raf = 0;
  let unPad: (() => void) | null = null;
  let keyWait: ((e: KeyboardEvent) => void) | null = null;
  const lvl = (v: number) => (v >= 0 ? '+' : '') + v;

  root.innerHTML = `<div class="page">
    <div class="topbar"><button class="iconbtn" data-back aria-label="חזרה">${I.back}</button><h1>הגדרות</h1></div>
    <div class="set-grid">
      <div class="card set-card wide">
        <h3>${I.clock} כיול השהיה</h3>
        <div class="calib">
          ${ring(0.5, { size: 110, stroke: 9, cls: 'cal-a', inner: `<div><b>${lvl(settings.audioOffset)}</b><small>ms שמע</small></div>` })}
          ${ring(0.5, { size: 110, stroke: 9, color: 'var(--b)', cls: 'cal-v', inner: `<div><b>${lvl(settings.videoOffset)}</b><small>ms תמונה</small></div>` })}
          <div class="grow"><p class="mute" style="margin:0 0 10px">הקש בקצב עם הצליל או ההבהוב, והמשחק יתאים את עצמו למכשיר שלך.</p>
          <button class="btn primary" data-cal>${I.wave} התחל כיול</button></div>
        </div>
      </div>
      <div class="card set-card wide">
        <h3>${I.keyboard} מקשים</h3>
        <div class="keygrid keys">${settings.keys.map((k, i) => `<button class="keycap" style="--c:${LANE_COLORS[i]}" data-key="${i}">${keyLabel(k)}</button>`).join('')}</div>
        <div class="set-row"><span>כוח במה</span><button class="keycap" style="--c:#9AE6FF;width:110px" data-key="star">${keyLabel(settings.starKey)}</button></div>
        <h3 style="margin-top:16px">${I.gamepad} שלט (PS5 וכל בקר)</h3>
        <div class="keygrid pads">${settings.pad.map((b, i) => `<button class="keycap" style="--c:${LANE_COLORS[i]}" data-pad="${i}">${padLabel(b)}</button>`).join('')}</div>
        <div class="set-row"><span>כוח במה / השהיה</span><span class="row"><button class="keycap" style="--c:#9AE6FF;width:80px" data-pad="star">${padLabel(settings.padStar)}</button><button class="keycap" style="--c:#A49DB3;width:80px" data-pad="pause">${padLabel(settings.padPause)}</button></span></div>
        <button class="btn ghost" data-reset-keys>${I.restart} ברירת מחדל</button>
      </div>
      <div class="card set-card">
        <h3>${I.mic} מיקרופון</h3>
        <div class="row">${ring(0, { size: 70, stroke: 7, cls: 'miclvl', inner: I.mic })}
          <div class="grow"><select class="sel mics"><option value="">ברירת מחדל</option></select>
          <button class="btn" style="margin-top:10px;width:100%" data-mic>${I.mic} בדוק מיקרופון</button></div></div>
        <button class="btn ghost" style="margin-top:8px" data-tuner>${I.tuner} כיוון גיטרה</button>
      </div>
      <div class="card set-card">
        <h3>${I.volume} שמע</h3>
        ${range('musicVol', 'עוצמת שיר', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
        ${range('sfxVol', 'עוצמת אפקטים', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
      </div>
      <div class="card set-card">
        <h3>${I.speed} משחק</h3>
        ${range('speed', 'מהירות מסלול', 0.6, 1.8, 0.1, (v) => `x${v.toFixed(1)}`)}
        <div class="set-row"><span>ביטול פסילה <small class="dim">(קשה ואלוף)</small></span><button class="switch ${settings.noFail ? 'on' : ''}" data-switch="noFail" role="switch" aria-checked="${settings.noFail}"></button></div>
      </div>
      <div class="card set-card">
        <h3>${I.sparkle} אפקטים חזותיים</h3>
        <div class="set-row"><span>איכות</span><div class="seg"><button data-fx="low">נמוכה</button><button data-fx="high">גבוהה</button></div></div>
        <p class="dim" style="font-size:13px;margin:0">נמוכה לטלפונים חלשים: בלי אורות במה, פחות חלקיקים.</p>
      </div>
      <div class="card set-card wide">
        <h3>${I.info} אודות</h3>
        <p class="mute" style="margin:0">שירים חופשיים מ-Internet Archive ומ-ccMixter ברישיונות Creative Commons. שם האמן, הרישיון וקישור למקור מוצגים בכל שיר. אין חשבונות, אין פרסומות ואין איסוף מידע — הכל נשמר במכשיר.</p>
        <p class="dim cache-l" style="margin:8px 0 0"></p>
      </div>
    </div>
    <div class="version">גרסה <span class="ltr">${VERSION}</span></div>
  </div>`;

  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  $('[data-back]').addEventListener('click', () => back('home'));
  $('[data-tuner]').addEventListener('click', () => go('tuner'));
  $('[data-cal]').addEventListener('click', () => calibrate(root, () => {
    setRing(root.querySelector('.cal-a'), 0.5 + settings.audioOffset / 600);
    setRing(root.querySelector('.cal-v'), 0.5 + settings.videoOffset / 600);
    root.querySelector('.cal-a .ring-in b')!.textContent = lvl(settings.audioOffset);
    root.querySelector('.cal-v .ring-in b')!.textContent = lvl(settings.videoOffset);
  }));
  setRing(root.querySelector('.cal-a'), 0.5 + settings.audioOffset / 600);
  setRing(root.querySelector('.cal-v'), 0.5 + settings.videoOffset / 600);
  cacheBytes().then((b) => { $('.cache-l').textContent = `מטמון שירים: ${(b / 1048576).toFixed(0)} MB מתוך 500 MB`; }).catch(() => undefined);

  root.querySelectorAll<HTMLInputElement>('input[type=range]').forEach((inp) => {
    const k = inp.dataset.k as keyof Settings;
    const fmt = (v: number) => (k === 'speed' ? `x${v.toFixed(1)}` : `${Math.round(v * 100)}%`);
    const upd = () => {
      (settings[k] as number) = +inp.value;
      inp.style.setProperty('--p', `${((+inp.value - +inp.min) / (+inp.max - +inp.min)) * 100}%`);
      inp.closest('.rg')!.querySelector('b')!.textContent = fmt(+inp.value);
      applyVolumes();
    };
    inp.addEventListener('input', upd);
    inp.addEventListener('change', () => saveSettings());
    upd();
  });
  root.querySelectorAll<HTMLElement>('[data-switch]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.switch as 'noFail';
    settings[k] = !settings[k];
    b.classList.toggle('on', settings[k]);
    b.setAttribute('aria-checked', String(settings[k]));
    saveSettings();
  }));
  const fxPaint = () => root.querySelectorAll<HTMLElement>('[data-fx]').forEach((b) => b.classList.toggle('on', b.dataset.fx === settings.fx));
  root.querySelectorAll<HTMLElement>('[data-fx]').forEach((b) => b.addEventListener('click', () => { settings.fx = b.dataset.fx as 'low' | 'high'; fxPaint(); saveSettings(); }));
  fxPaint();

  // key rebinding
  const stopWait = () => { if (keyWait) window.removeEventListener('keydown', keyWait, true); keyWait = null; unPad?.(); unPad = null; root.querySelectorAll('.keycap.wait').forEach((e) => e.classList.remove('wait')); };
  root.querySelectorAll<HTMLElement>('[data-key]').forEach((b) => b.addEventListener('click', () => {
    stopWait();
    b.classList.add('wait');
    keyWait = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      if (e.code === 'Escape') { stopWait(); return; }
      const slot = b.dataset.key!;
      if (slot === 'star') settings.starKey = e.code;
      else {
        const i = +slot;
        const other = settings.keys.indexOf(e.code);
        if (other >= 0 && other !== i) settings.keys[other] = settings.keys[i];
        settings.keys[i] = e.code;
      }
      saveSettings();
      stopWait();
      repaintKeys();
    };
    window.addEventListener('keydown', keyWait, true);
  }));
  root.querySelectorAll<HTMLElement>('[data-pad]').forEach((b) => b.addEventListener('click', () => {
    stopWait();
    b.classList.add('wait');
    toast('לחץ על כפתור בשלט');
    unPad = onPadButton((btn, down) => {
      if (!down) return;
      const slot = b.dataset.pad!;
      if (slot === 'star') settings.padStar = btn;
      else if (slot === 'pause') settings.padPause = btn;
      else {
        const i = +slot;
        const other = settings.pad.indexOf(btn);
        if (other >= 0 && other !== i) settings.pad[other] = settings.pad[i];
        settings.pad[i] = btn;
      }
      saveSettings();
      stopWait();
      repaintKeys();
    });
  }));
  const repaintKeys = () => {
    root.querySelectorAll<HTMLElement>('[data-key]').forEach((b) => { b.textContent = keyLabel(b.dataset.key === 'star' ? settings.starKey : settings.keys[+b.dataset.key!]); });
    root.querySelectorAll<HTMLElement>('[data-pad]').forEach((b) => {
      const s = b.dataset.pad!;
      b.textContent = padLabel(s === 'star' ? settings.padStar : s === 'pause' ? settings.padPause : settings.pad[+s]);
    });
  };
  $('[data-reset-keys]').addEventListener('click', () => {
    settings.keys = [...DEFAULT_SETTINGS.keys]; settings.pad = [...DEFAULT_SETTINGS.pad];
    settings.starKey = DEFAULT_SETTINGS.starKey; settings.padStar = DEFAULT_SETTINGS.padStar; settings.padPause = DEFAULT_SETTINGS.padPause;
    saveSettings(); repaintKeys();
  });

  // microphone
  const micSel = $<HTMLSelectElement>('.mics');
  const fillMics = () => listMics().then((ms) => {
    micSel.innerHTML = '<option value="">ברירת מחדל</option>' + ms.filter((m) => m.deviceId && m.deviceId !== 'default').map((m, i) => `<option value="${m.deviceId}">${m.label || `מיקרופון ${i + 1}`}</option>`).join('');
    micSel.value = settings.micId;
  });
  fillMics();
  micSel.addEventListener('change', () => { settings.micId = micSel.value; saveSettings(); if (mic) startMic(); });
  const startMic = async () => {
    mic?.stop();
    mic = new Mic();
    try { await mic.start(); } catch { toast('אין גישה למיקרופון'); mic = null; return; }
    fillMics();
    cancelAnimationFrame(raf);
    const loop = () => { if (!mic) return; setRing(root.querySelector('.miclvl'), mic.read().level); raf = requestAnimationFrame(loop); };
    loop();
  };
  $('[data-mic]').addEventListener('click', startMic);

  return () => { stopWait(); mic?.stop(); cancelAnimationFrame(raf); };
}

function range(k: keyof Settings, label: string, min: number, max: number, step: number, fmt: (v: number) => string): string {
  const v = settings[k] as number;
  return `<div class="rg"><div class="set-row"><span>${label}</span><b class="ltr">${fmt(v)}</b></div>
    <input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${label}"></div>`;
}

/** Tap-along calibration: 8 audible ticks (audio offset) then 8 flashes (visual offset). */
function calibrate(root: HTMLElement, done: () => void): void {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.style.position = 'fixed';
  ov.innerHTML = `<div class="pausebox">
    <h2 class="cal-title">הקש עם הצליל</h2>
    <p class="mute cal-sub">הקש על המסך, על רווח או על כל כפתור בדיוק כשאתה שומע את הטיק</p>
    <div style="display:grid;place-items:center">${ring(0, { size: 190, stroke: 12, cls: 'cal-ring', inner: '<div><b class="ltr cal-ms" style="font-size:34px">--</b><br><small class="mute">ms</small></div>' })}</div>
    <div class="cal-flash" style="width:90px;height:90px;border-radius:50%;margin:0 auto;background:#2a2633;transition:background .05s"></div>
    <button class="btn ghost" data-x>${I.close} סגור</button>
  </div>`;
  document.body.append(ov);
  const c = audioCtx();
  const BEAT = 0.6, N = 10;
  let phase: 'audio' | 'video' = 'audio';
  let times: number[] = [];
  const taps: number[] = [];
  const msEl = ov.querySelector<HTMLElement>('.cal-ms')!;
  const flash = ov.querySelector<HTMLElement>('.cal-flash')!;
  let raf = 0, t0 = 0;
  const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] ?? 0; };
  const startAudio = () => {
    phase = 'audio';
    taps.length = 0;
    t0 = c.currentTime + 1;
    times = Array.from({ length: N }, (_, i) => t0 + i * BEAT);
    times.forEach(scheduleTick);
    flash.style.visibility = 'hidden';
  };
  const startVideo = () => {
    phase = 'video';
    taps.length = 0;
    ov.querySelector('.cal-title')!.textContent = 'הקש עם ההבהוב';
    ov.querySelector('.cal-sub')!.textContent = 'עכשיו בלי צליל: הקש בדיוק כשהעיגול נדלק';
    flash.style.visibility = 'visible';
    t0 = performance.now() + 1000;
    times = Array.from({ length: N }, (_, i) => t0 + i * BEAT * 1000);
    const loop = () => {
      const now = performance.now();
      const on = times.some((t) => now >= t && now < t + 90);
      flash.style.background = on ? '#FFB23E' : '#2a2633';
      raf = requestAnimationFrame(loop);
    };
    loop();
  };
  const tap = (perf: number) => {
    if (phase === 'audio') {
      const heard = heardCtxTime(perf);
      const near = times.reduce((b, t) => (Math.abs(t - heard) < Math.abs(b - heard) ? t : b), times[0]);
      if (Math.abs(near - heard) > 0.3) return;
      taps.push((heard - near) * 1000);
    } else {
      const near = times.reduce((b, t) => (Math.abs(t - perf) < Math.abs(b - perf) ? t : b), times[0]);
      if (Math.abs(near - perf) > 300) return;
      taps.push(perf - near);
    }
    const m = Math.round(median(taps));
    msEl.textContent = (m >= 0 ? '+' : '') + m;
    setRing(ov.querySelector('.cal-ring'), taps.length / (N - 2));
    if (taps.length >= N - 2) {
      if (phase === 'audio') {
        settings.audioOffset = Math.max(-200, Math.min(300, settings.audioOffset + m));
        saveSettings();
        setTimeout(startVideo, 500);
      } else {
        settings.videoOffset = Math.max(-200, Math.min(300, -m));
        saveSettings();
        toast('הכיול נשמר');
        close();
      }
    }
  };
  const kd = (e: KeyboardEvent) => { if (e.code === 'Escape') close(); else if (!e.repeat) { e.preventDefault(); tap(e.timeStamp); } };
  const pd = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('[data-x]')) tap(e.timeStamp); };
  const close = () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', kd, true); ov.remove(); done(); };
  window.addEventListener('keydown', kd, true);
  ov.addEventListener('pointerdown', pd);
  ov.querySelector('[data-x]')!.addEventListener('click', close);
  void root;
  startAudio();
}
